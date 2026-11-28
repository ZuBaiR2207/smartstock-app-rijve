package com.smartstock.smartstock_api.forecast;

import com.smartstock.smartstock_api.item.Item;
import com.smartstock.smartstock_api.item.ItemRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Stretch analysis for the thesis: hold out the last 14 days of usage and score
 * three simple forecasters with MAE and MAPE, storing the result per item.
 */
@Service
@Transactional
public class ForecastEvaluationService {

    private static final int HORIZON_DAYS = 14;
    private static final int MIN_HISTORY_DAYS = 14;

    private final ItemRepository itemRepository;
    private final DailyUsageRepository dailyUsageRepository;
    private final ForecastEvaluationRepository evaluationRepository;
    private final Clock clock;
    private final ZoneId zone;

    public ForecastEvaluationService(ItemRepository itemRepository,
                                     DailyUsageRepository dailyUsageRepository,
                                     ForecastEvaluationRepository evaluationRepository,
                                     Clock clock,
                                     @Value("${app.timezone:Asia/Kuala_Lumpur}") String timezone) {
        this.itemRepository = itemRepository;
        this.dailyUsageRepository = dailyUsageRepository;
        this.evaluationRepository = evaluationRepository;
        this.clock = clock;
        this.zone = ZoneId.of(timezone);
    }

    public List<ForecastEvaluationResponse> evaluate() {
        List<ForecastEvaluationResponse> results = new ArrayList<>();

        for (Item item : itemRepository.findAll()) {
            if (!item.isActive()) continue;

            List<DailyUsage> rows = dailyUsageRepository
                    .findByItemIdOrderByUsageDateAsc(item.getId());
            if (rows.size() < MIN_HISTORY_DAYS + 1) continue;

            Map<LocalDate, BigDecimal> usage = new HashMap<>();
            for (DailyUsage row : rows) {
                usage.put(row.getUsageDate(), row.getUsageQty());
            }

            List<DailyUsage> holdout = rows.subList(
                    Math.max(0, rows.size() - HORIZON_DAYS), rows.size());

            evaluationRepository.deleteByItemId(item.getId());

            results.add(score(item, "SMA7", holdout, usage,
                    day -> average(usage, day, 7)));
            results.add(score(item, "SMA14", holdout, usage,
                    day -> average(usage, day, 14)));
            results.add(score(item, "SAME_WEEKDAY", holdout, usage,
                    day -> sameWeekdayAverage(rows, day)));
        }

        if (results.isEmpty()) {
            return results;
        }
        return results.stream().map(this::persist).toList();
    }

    public List<ForecastEvaluationResponse> latest() {
        Map<Long, String> names = new HashMap<>();
        for (Item item : itemRepository.findAll()) {
            names.put(item.getId(), item.getNameEn());
        }
        return evaluationRepository.findTop200ByOrderByIdDesc().stream()
                .map(row -> new ForecastEvaluationResponse(
                        row.getItemId(),
                        names.getOrDefault(row.getItemId(), "Item " + row.getItemId()),
                        row.getMethod(), row.getMae(), row.getMape(),
                        row.getPeriodFrom(), row.getPeriodTo()))
                .toList();
    }

    private interface Predictor {
        BigDecimal predict(LocalDate day);
    }

    private ForecastEvaluationResponse score(Item item, String method,
                                             List<DailyUsage> holdout,
                                             Map<LocalDate, BigDecimal> usage,
                                             Predictor predictor) {
        BigDecimal absoluteError = BigDecimal.ZERO;
        BigDecimal percentageError = BigDecimal.ZERO;
        int percentageCount = 0;

        for (DailyUsage row : holdout) {
            BigDecimal predicted = predictor.predict(row.getUsageDate());
            BigDecimal actual = row.getUsageQty();
            BigDecimal error = predicted.subtract(actual).abs();
            absoluteError = absoluteError.add(error);
            if (actual.signum() > 0) {
                percentageError = percentageError.add(
                        error.divide(actual, 6, RoundingMode.HALF_UP)
                                .multiply(BigDecimal.valueOf(100)));
                percentageCount++;
            }
        }

        BigDecimal mae = absoluteError.divide(
                BigDecimal.valueOf(holdout.size()), 4, RoundingMode.HALF_UP);
        BigDecimal mape = percentageCount == 0
                ? null
                : percentageError.divide(BigDecimal.valueOf(percentageCount), 4, RoundingMode.HALF_UP);

        return new ForecastEvaluationResponse(
                item.getId(), item.getNameEn(), method, mae, mape,
                holdout.get(0).getUsageDate(),
                holdout.get(holdout.size() - 1).getUsageDate());
    }

    private ForecastEvaluationResponse persist(ForecastEvaluationResponse result) {
        ForecastEvaluation row = new ForecastEvaluation();
        row.setItemId(result.itemId());
        row.setMethod(result.method());
        row.setMae(result.mae());
        row.setMape(result.mape());
        row.setPeriodFrom(result.periodFrom());
        row.setPeriodTo(result.periodTo());
        evaluationRepository.save(row);
        return result;
    }

    private BigDecimal average(Map<LocalDate, BigDecimal> usage, LocalDate day, int window) {
        BigDecimal total = BigDecimal.ZERO;
        for (int offset = 1; offset <= window; offset++) {
            total = total.add(usage.getOrDefault(day.minusDays(offset), BigDecimal.ZERO));
        }
        return total.divide(BigDecimal.valueOf(window), 4, RoundingMode.HALF_UP);
    }

    private BigDecimal sameWeekdayAverage(List<DailyUsage> rows, LocalDate day) {
        BigDecimal total = BigDecimal.ZERO;
        int count = 0;
        for (DailyUsage row : rows) {
            if (row.getUsageDate().isBefore(day)
                    && row.getUsageDate().getDayOfWeek() == day.getDayOfWeek()) {
                total = total.add(row.getUsageQty());
                count++;
            }
        }
        if (count == 0) return BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP);
        return total.divide(BigDecimal.valueOf(count), 4, RoundingMode.HALF_UP);
    }
}
