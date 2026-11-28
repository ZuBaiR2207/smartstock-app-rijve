package com.smartstock.smartstock_api.forecast;

import com.smartstock.smartstock_api.stock.StockMovementRepository;
import com.smartstock.smartstock_api.stock.StockMovementType;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;

@Service
@Transactional
public class DailyUsageService {

    private static final Logger log = LoggerFactory.getLogger(DailyUsageService.class);

    private final StockMovementRepository stockMovementRepository;
    private final DailyUsageRepository dailyUsageRepository;
    private final ZoneId zone;
    private final Clock clock;

    public DailyUsageService(StockMovementRepository stockMovementRepository,
                             DailyUsageRepository dailyUsageRepository,
                             @Value("${app.timezone:Asia/Kuala_Lumpur}") String timezone,
                             Clock clock) {
        this.stockMovementRepository = stockMovementRepository;
        this.dailyUsageRepository = dailyUsageRepository;
        this.zone = ZoneId.of(timezone);
        this.clock = clock;
    }

    /** Asia/Kuala_Lumpur day boundary, not UTC: a 1am usage belongs to that day. */
    public void aggregate(LocalDate date) {
        var from = date.atStartOfDay(zone).toOffsetDateTime();
        var to = date.plusDays(1).atStartOfDay(zone).toOffsetDateTime();

        var totals = stockMovementRepository.sumByItemBetween(StockMovementType.USAGE, from, to);
        for (var total : totals) {
            BigDecimal quantity = total.getUsageQty().setScale(3, RoundingMode.HALF_UP);
            DailyUsage row = dailyUsageRepository
                    .findByItemIdAndUsageDate(total.getItemId(), date)
                    .orElseGet(() -> {
                        DailyUsage fresh = new DailyUsage();
                        fresh.setItemId(total.getItemId());
                        fresh.setUsageDate(date);
                        return fresh;
                    });
            row.setUsageQty(quantity);
            row.setWeekday((short) date.getDayOfWeek().getValue());
            dailyUsageRepository.save(row);
        }
        log.info("Aggregated daily usage for {} ({} items)", date, totals.size());
    }

    public void aggregateYesterday() {
        aggregate(LocalDate.now(clock.withZone(zone)).minusDays(1));
    }
}
