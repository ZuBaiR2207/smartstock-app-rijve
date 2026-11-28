package com.smartstock.smartstock_api.report;

import com.smartstock.smartstock_api.item.Item;
import com.smartstock.smartstock_api.item.ItemRepository;
import com.smartstock.smartstock_api.purchase.PurchaseOrderRepository;
import com.smartstock.smartstock_api.purchase.PurchaseOrderStatus;
import com.smartstock.smartstock_api.stock.StockMovement;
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
import java.time.OffsetDateTime;
import java.time.ZoneId;
import com.smartstock.smartstock_api.item.ItemRepository;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

@Service
@Transactional(readOnly = true)
public class ReportService {

    private static final EnumSet<PurchaseOrderStatus> OPEN_ORDERS = EnumSet.of(
            PurchaseOrderStatus.DRAFT,
            PurchaseOrderStatus.PENDING_APPROVAL,
            PurchaseOrderStatus.APPROVED,
            PurchaseOrderStatus.SENT,
            PurchaseOrderStatus.PARTIALLY_RECEIVED);

    private final ItemRepository itemRepository;
    private final SupplierItemRepository supplierItemRepository;
    private final StockMovementRepository stockMovementRepository;
    private final PurchaseOrderRepository purchaseOrderRepository;
    private final ZoneId zone;
    private final Clock clock;

    public ReportService(ItemRepository itemRepository,
                         SupplierItemRepository supplierItemRepository,
                         StockMovementRepository stockMovementRepository,
                         PurchaseOrderRepository purchaseOrderRepository,
                         @Value("${app.timezone:Asia/Kuala_Lumpur}") String timezone,
                         Clock clock) {
        this.itemRepository = itemRepository;
        this.supplierItemRepository = supplierItemRepository;
        this.stockMovementRepository = stockMovementRepository;
        this.purchaseOrderRepository = purchaseOrderRepository;
        this.zone = ZoneId.of(timezone);
        this.clock = clock;
    }

    public ReportSummaryResponse summary() {
        LocalDate today = LocalDate.now(clock.withZone(zone));
        OffsetDateTime monthStart = today.withDayOfMonth(1).atStartOfDay(zone).toOffsetDateTime();

        // Value stock at the cheapest supplier price we know, so no cost column is needed.
        Map<Long, BigDecimal> priceByItem = cheapestPrices();
        List<Item> items = itemRepository.findAll();

        BigDecimal stockValue = BigDecimal.ZERO;
        List<ReportSummaryResponse.LowStockRow> lowStock = new ArrayList<>();
        for (Item item : items) {
            BigDecimal price = priceByItem.getOrDefault(item.getId(), BigDecimal.ZERO);
            stockValue = stockValue.add(item.getQuantity().multiply(price));

            if (item.getQuantity().compareTo(item.getSafetyStock()) <= 0) {
                lowStock.add(new ReportSummaryResponse.LowStockRow(
                        item.getId(), item.getSku(), item.getNameEn(), item.getUnit(),
                        item.getQuantity(), item.getSafetyStock()));
            }
        }
        lowStock.sort(Comparator.comparing(ReportSummaryResponse.LowStockRow::quantity));

        List<StockMovement> waste = stockMovementRepository
                .findByTypeAndCreatedAtBetween(StockMovementType.WASTE, monthStart, OffsetDateTime.now(clock));
        Map<String, BigDecimal> wasteByReason = new TreeMap<>();
        BigDecimal wasteQty = BigDecimal.ZERO;
        BigDecimal wasteValue = BigDecimal.ZERO;
        for (StockMovement movement : waste) {
            BigDecimal qty = movement.getQuantity().abs();
            wasteQty = wasteQty.add(qty);
            wasteValue = wasteValue.add(qty.multiply(
                    priceByItem.getOrDefault(movement.getItem().getId(), BigDecimal.ZERO)));
            String reason = movement.getReasonCode() == null ? "OTHER" : movement.getReasonCode();
            wasteByReason.merge(reason, qty, BigDecimal::add);
        }

        long pendingApprovals = purchaseOrderRepository.countByStatus(
                PurchaseOrderStatus.PENDING_APPROVAL);
        long openOrders = purchaseOrderRepository.countByStatusIn(OPEN_ORDERS);
        long expiringSoon = countExpiringSoon(today);

        return new ReportSummaryResponse(
                stockValue.setScale(2, RoundingMode.HALF_UP),
                wasteQty.setScale(3, RoundingMode.HALF_UP),
                wasteValue.setScale(2, RoundingMode.HALF_UP),
                lowStock.size(),
                pendingApprovals,
                openOrders,
                expiringSoon,
                lowStock.stream().limit(10).toList(),
                wasteByReason.entrySet().stream()
                        .map(entry -> new ReportSummaryResponse.WasteReasonRow(
                                entry.getKey(), entry.getValue().setScale(3, RoundingMode.HALF_UP)))
                        .toList());
    }

    /** Waste for any period, by reason and by day, so the report can be charted (R2). */
    public WasteReportResponse waste(LocalDate from, LocalDate to) {
        OffsetDateTime start = from.atStartOfDay(zone).toOffsetDateTime();
        OffsetDateTime end = to.plusDays(1).atStartOfDay(zone).toOffsetDateTime();

        Map<Long, BigDecimal> priceByItem = cheapestPrices();
        List<StockMovement> waste = stockMovementRepository
                .findByTypeAndCreatedAtBetween(StockMovementType.WASTE, start, end);

        Map<String, BigDecimal> byReason = new TreeMap<>();
        Map<LocalDate, BigDecimal> quantityByDay = new LinkedHashMap<>();
        Map<LocalDate, BigDecimal> valueByDay = new LinkedHashMap<>();
        for (LocalDate date = from; !date.isAfter(to); date = date.plusDays(1)) {
            quantityByDay.put(date, BigDecimal.ZERO);
            valueByDay.put(date, BigDecimal.ZERO);
        }

        BigDecimal totalQty = BigDecimal.ZERO;
        BigDecimal totalValue = BigDecimal.ZERO;
        for (StockMovement movement : waste) {
            BigDecimal qty = movement.getQuantity().abs();
            BigDecimal value = qty.multiply(
                    priceByItem.getOrDefault(movement.getItem().getId(), BigDecimal.ZERO));
            totalQty = totalQty.add(qty);
            totalValue = totalValue.add(value);

            String reason = movement.getReasonCode() == null ? "OTHER" : movement.getReasonCode();
            byReason.merge(reason, qty, BigDecimal::add);

            LocalDate day = movement.getCreatedAt().atZoneSameInstant(zone).toLocalDate();
            quantityByDay.merge(day, qty, BigDecimal::add);
            valueByDay.merge(day, value, BigDecimal::add);
        }

        List<WasteReportResponse.DailyRow> byDay = quantityByDay.entrySet().stream()
                .map(entry -> new WasteReportResponse.DailyRow(
                        entry.getKey(),
                        entry.getValue().setScale(3, RoundingMode.HALF_UP),
                        valueByDay.getOrDefault(entry.getKey(), BigDecimal.ZERO)
                                .setScale(2, RoundingMode.HALF_UP)))
                .toList();

        return new WasteReportResponse(
                from, to,
                totalQty.setScale(3, RoundingMode.HALF_UP),
                totalValue.setScale(2, RoundingMode.HALF_UP),
                byReason.entrySet().stream()
                        .map(entry -> new ReportSummaryResponse.WasteReasonRow(
                                entry.getKey(), entry.getValue().setScale(3, RoundingMode.HALF_UP)))
                        .toList(),
                byDay);
    }

    /** Perishable stock that should be used within three days (Today screen, section 2). */
    public List<ExpiringItemResponse> expiring() {
        LocalDate today = LocalDate.now(clock.withZone(zone));
        List<StockMovement> movements = stockMovementRepository.findExpiring(
                StockMovementType.IN, today, today.plusDays(3));

        Map<Long, ExpiringItemResponse> merged = new LinkedHashMap<>();
        for (StockMovement movement : movements) {
            Long itemId = movement.getItem().getId();
            ExpiringItemResponse existing = merged.get(itemId);
            if (existing == null) {
                merged.put(itemId, new ExpiringItemResponse(
                        itemId,
                        movement.getItem().getNameEn(),
                        movement.getItem().getNameMs(),
                        movement.getItem().getUnit(),
                        movement.getQuantity().abs(),
                        movement.getExpiryDate()));
            } else {
                merged.put(itemId, new ExpiringItemResponse(
                        itemId, existing.nameEn(), existing.nameMs(), existing.unit(),
                        existing.quantity().add(movement.getQuantity().abs()),
                        movement.getExpiryDate().isBefore(existing.expiryDate())
                                ? movement.getExpiryDate()
                                : existing.expiryDate()));
            }
        }
        return merged.values().stream()
                .sorted(Comparator.comparing(ExpiringItemResponse::expiryDate))
                .toList();
    }

    private Map<Long, BigDecimal> cheapestPrices() {
        Map<Long, BigDecimal> prices = new HashMap<>();
        for (SupplierItem supplierItem : supplierItemRepository.findAllOrdered()) {
            if (!supplierItem.getSupplier().isActive()) continue;
            prices.putIfAbsent(supplierItem.getItem().getId(), supplierItem.getUnitPrice());
        }
        return prices;
    }

    // Deliveries that came in recently and are close to expiring.
    private long countExpiringSoon(LocalDate today) {
        OffsetDateTime from = today.minusDays(14).atStartOfDay(zone).toOffsetDateTime();
        OffsetDateTime to = today.plusDays(1).atStartOfDay(zone).toOffsetDateTime();
        return stockMovementRepository
                .findByTypeAndCreatedAtBetween(StockMovementType.IN, from, to).stream()
                .filter(movement -> movement.getExpiryDate() != null
                        && !movement.getExpiryDate().isAfter(today.plusDays(3)))
                .count();
    }
}
