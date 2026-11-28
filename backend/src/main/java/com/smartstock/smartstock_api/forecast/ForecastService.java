package com.smartstock.smartstock_api.forecast;

import com.smartstock.smartstock_api.item.Item;
import com.smartstock.smartstock_api.item.ItemRepository;
import com.smartstock.smartstock_api.purchase.PurchaseOrderItemRepository;
import com.smartstock.smartstock_api.purchase.PurchaseOrderStatus;
import com.smartstock.smartstock_api.settings.SettingsService;
import com.smartstock.smartstock_api.stock.StockMovementRepository;
import com.smartstock.smartstock_api.stock.StockMovementType;
import com.smartstock.smartstock_api.supplier.SupplierItem;
import com.smartstock.smartstock_api.supplier.SupplierItemRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class ForecastService {

    // Orders that will still arrive, so they reduce the suggested quantity (R15).
    private static final EnumSet<PurchaseOrderStatus> INCOMING = EnumSet.of(
            PurchaseOrderStatus.PENDING_APPROVAL,
            PurchaseOrderStatus.APPROVED,
            PurchaseOrderStatus.SENT,
            PurchaseOrderStatus.PARTIALLY_RECEIVED);

    private final SettingsService settingsService;
    private final ItemRepository itemRepository;
    private final DailyUsageRepository dailyUsageRepository;
    private final SupplierItemRepository supplierItemRepository;
    private final PurchaseOrderItemRepository purchaseOrderItemRepository;
    private final StockMovementRepository stockMovementRepository;
    private final ZoneId zone;
    private final Clock clock;

    public ForecastService(SettingsService settingsService,
                           ItemRepository itemRepository,
                           DailyUsageRepository dailyUsageRepository,
                           SupplierItemRepository supplierItemRepository,
                           PurchaseOrderItemRepository purchaseOrderItemRepository,
                           StockMovementRepository stockMovementRepository,
                           @Value("${app.timezone:Asia/Kuala_Lumpur}") String timezone,
                           Clock clock) {
        this.settingsService = settingsService;
        this.itemRepository = itemRepository;
        this.dailyUsageRepository = dailyUsageRepository;
        this.supplierItemRepository = supplierItemRepository;
        this.purchaseOrderItemRepository = purchaseOrderItemRepository;
        this.stockMovementRepository = stockMovementRepository;
        this.zone = ZoneId.of(timezone);
        this.clock = clock;
    }

    public List<ReorderSuggestionResponse> suggestions() {
        return compute().stream()
                .filter(row -> row.suggested().signum() > 0)
                .map(this::toSuggestion)
                .toList();
    }

    public List<ReorderOverviewResponse> overview() {
        LocalDate today = LocalDate.now(clock.withZone(zone));
        LocalDate soon = today.plusDays(3);
        return compute().stream()
                .map(row -> new ReorderOverviewResponse(
                        row.item().getId(),
                        row.average(),
                        row.reorderPoint(),
                        row.onOrder(),
                        row.suggested(),
                        row.enoughData(),
                        row.nextExpiry(),
                        row.nextExpiry() != null && !row.nextExpiry().isAfter(soon)))
                .toList();
    }

    private record Row(Item item, SupplierItem supplierItem, BigDecimal average,
                       BigDecimal reorderPoint, BigDecimal onOrder, BigDecimal target,
                       BigDecimal suggested, int usageDays, boolean enoughData,
                       LocalDate nextExpiry) {}

    private List<Row> compute() {
        var settings = settingsService.current();
        int forecastDays = settings.getForecastDays();
        LocalDate today = LocalDate.now(clock.withZone(zone));
        LocalDate from = today.minusDays(forecastDays);
        LocalDate to = today.minusDays(1);

        Map<Long, List<DailyUsage>> usageByItem = dailyUsageRepository
                .findByUsageDateBetween(from, to).stream()
                .collect(Collectors.groupingBy(DailyUsage::getItemId));

        // Preferred supplier first, then the cheapest one.
        Map<Long, SupplierItem> supplierByItem = new HashMap<>();
        for (SupplierItem supplierItem : supplierItemRepository.findAllOrdered()) {
            if (!supplierItem.getSupplier().isActive()) continue;
            supplierByItem.putIfAbsent(supplierItem.getItem().getId(), supplierItem);
        }

        Map<Long, BigDecimal> onOrder = purchaseOrderItemRepository.sumOnOrderByItem(INCOMING).stream()
                .collect(Collectors.toMap(
                        PurchaseOrderItemRepository.ItemOnOrder::getItemId,
                        PurchaseOrderItemRepository.ItemOnOrder::getOnOrder));

        Map<Long, LocalDate> expiries = stockMovementRepository
                .findEarliestExpiry(StockMovementType.IN, today).stream()
                .collect(Collectors.toMap(
                        StockMovementRepository.ItemExpiry::getItemId,
                        StockMovementRepository.ItemExpiry::getExpiry));

        List<Row> result = new ArrayList<>();
        for (Item item : itemRepository.findAll()) {
            if (!item.isActive()) continue;

            List<DailyUsage> days = usageByItem.getOrDefault(item.getId(), List.of());
            BigDecimal totalUsage = days.stream()
                    .map(DailyUsage::getUsageQty)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            BigDecimal average = totalUsage.divide(
                    BigDecimal.valueOf(forecastDays), 4, RoundingMode.HALF_UP);

            SupplierItem supplierItem = supplierByItem.get(item.getId());
            int leadTime = supplierItem != null ? supplierItem.getLeadTimeDays() : 1;

            // R13: reorder point = average daily usage x lead time + safety stock.
            BigDecimal reorderPoint = average
                    .multiply(BigDecimal.valueOf(leadTime))
                    .add(item.getSafetyStock())
                    .setScale(2, RoundingMode.HALF_UP);

            BigDecimal ordered = onOrder.getOrDefault(item.getId(), BigDecimal.ZERO);
            BigDecimal available = item.getQuantity().add(ordered);
            boolean enoughData = days.size() >= forecastDays;

            // R14: target level = average x (lead time + review days) + safety stock.
            BigDecimal target = item.getTargetLevel() != null
                    ? item.getTargetLevel()
                    : average.multiply(BigDecimal.valueOf(leadTime + item.getReviewDays()))
                            .add(item.getSafetyStock())
                            .setScale(3, RoundingMode.HALF_UP);

            boolean needsOrder = enoughData
                    ? available.compareTo(reorderPoint) < 0
                    : item.getTargetLevel() != null && available.compareTo(target) < 0;

            BigDecimal rawSuggestion = target.subtract(available);
            BigDecimal suggested = needsOrder && rawSuggestion.signum() > 0
                    ? roundToPackAndMinimum(rawSuggestion, supplierItem)
                    : BigDecimal.ZERO.setScale(3, RoundingMode.HALF_UP);

            result.add(new Row(item, supplierItem, average, reorderPoint, ordered,
                    target, suggested, days.size(), enoughData, expiries.get(item.getId())));
        }
        return result;
    }

    private ReorderSuggestionResponse toSuggestion(Row row) {
        Item item = row.item();
        SupplierItem supplierItem = row.supplierItem();
        return new ReorderSuggestionResponse(
                item.getId(), item.getSku(), item.getNameEn(), item.getNameMs(), item.getUnit(),
                item.getQuantity(), item.getSafetyStock(), item.getTargetLevel(),
                row.average(), row.reorderPoint(), row.usageDays(), row.enoughData(),
                row.suggested(),
                supplierItem != null ? supplierItem.getSupplier().getId() : null,
                supplierItem != null ? supplierItem.getSupplier().getName() : null,
                supplierItem != null ? supplierItem.getUnitPrice() : null,
                supplierItem != null ? supplierItem.getLeadTimeDays() : null,
                supplierItem != null ? supplierItem.getPackSize() : null,
                row.onOrder(),
                supplierItem != null);
    }

    private BigDecimal roundToPackAndMinimum(BigDecimal raw, SupplierItem supplierItem) {
        BigDecimal minimum = supplierItem != null ? supplierItem.getMinOrderQty() : BigDecimal.ZERO;
        BigDecimal pack = supplierItem != null ? supplierItem.getPackSize() : BigDecimal.ONE;
        BigDecimal quantity = raw.max(minimum);
        // Pack rounding always goes up: half a pack cannot be delivered.
        BigDecimal packs = quantity.divide(pack, 0, RoundingMode.CEILING);
        return packs.multiply(pack).setScale(3, RoundingMode.HALF_UP);
    }

    public String zoneName() {
        return zone.getId() + " " + LocalDate.now(clock.withZone(zone));
    }
}
