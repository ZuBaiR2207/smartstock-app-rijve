package com.smartstock.smartstock_api.purchase;

import com.smartstock.smartstock_api.common.BusinessException;
import com.smartstock.smartstock_api.common.ConflictException;
import com.smartstock.smartstock_api.forecast.ForecastService;
import com.smartstock.smartstock_api.forecast.ReorderSuggestionResponse;
import com.smartstock.smartstock_api.item.Item;
import com.smartstock.smartstock_api.item.ItemRepository;
import com.smartstock.smartstock_api.settings.SettingsService;
import com.smartstock.smartstock_api.stock.CreateStockMovementRequest;
import com.smartstock.smartstock_api.stock.StockMovementType;
import com.smartstock.smartstock_api.stock.StockService;
import com.smartstock.smartstock_api.supplier.Supplier;
import com.smartstock.smartstock_api.supplier.SupplierItem;
import com.smartstock.smartstock_api.supplier.SupplierItemRepository;
import com.smartstock.smartstock_api.supplier.SupplierRepository;
import com.smartstock.smartstock_api.user.UserRepository;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
@Transactional
public class PurchaseOrderService {

    private static final int QUANTITY_SCALE = 3;

    private final PurchaseOrderRepository purchaseOrderRepository;
    private final SupplierRepository supplierRepository;
    private final SupplierItemRepository supplierItemRepository;
    private final ItemRepository itemRepository;
    private final SettingsService settingsService;
    private final ForecastService forecastService;
    private final StockService stockService;
    private final UserRepository userRepository;
    private final Clock clock;
    private final ZoneId zone;

    public PurchaseOrderService(PurchaseOrderRepository purchaseOrderRepository,
                                SupplierRepository supplierRepository,
                                SupplierItemRepository supplierItemRepository,
                                ItemRepository itemRepository,
                                SettingsService settingsService,
                                ForecastService forecastService,
                                StockService stockService,
                                UserRepository userRepository,
                                Clock clock,
                                @Value("${app.timezone:Asia/Kuala_Lumpur}") String timezone) {
        this.purchaseOrderRepository = purchaseOrderRepository;
        this.supplierRepository = supplierRepository;
        this.supplierItemRepository = supplierItemRepository;
        this.itemRepository = itemRepository;
        this.settingsService = settingsService;
        this.forecastService = forecastService;
        this.stockService = stockService;
        this.userRepository = userRepository;
        this.clock = clock;
        this.zone = ZoneId.of(timezone);
    }

    @Transactional(readOnly = true)
    public List<PurchaseOrderResponse> list(PurchaseOrderStatus status) {
        List<PurchaseOrder> orders = status == null
                ? purchaseOrderRepository.findAllDetailed()
                : purchaseOrderRepository.findByStatusOrderByIdDesc(status);
        return orders.stream().map(PurchaseOrderResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public PurchaseOrderResponse get(Long id) {
        return PurchaseOrderResponse.from(findDetail(id));
    }

    public PurchaseOrderResponse create(PurchaseOrderRequest req, Long userId) {
        return PurchaseOrderResponse.from(createEntity(req, userId));
    }

    private PurchaseOrder createEntity(PurchaseOrderRequest req, Long userId) {
        Supplier supplier = supplierRepository.findById(req.supplierId())
                .orElseThrow(() -> new EntityNotFoundException(
                        "Supplier not found: " + req.supplierId()));
        if (!supplier.isActive()) {
            throw new BusinessException("Supplier is not active: " + supplier.getName());
        }

        PurchaseOrder order = new PurchaseOrder();
        order.setSupplier(supplier);
        order.setExpectedDate(req.expectedDate());
        order.setNotes(trimToNull(req.notes()));
        order.setCreatedBy(userRepository.getReferenceById(userId));
        // Unique placeholder until the row has an id to build the real number from.
        // Short because po_number is VARCHAR(30).
        order.setPoNumber("TMP-" + UUID.randomUUID().toString().substring(0, 12));

        Set<Long> seen = new HashSet<>();
        for (PurchaseOrderLineRequest line : req.lines()) {
            if (!seen.add(line.itemId())) {
                throw new BusinessException("Each item can appear only once in an order.");
            }
            Item item = itemRepository.findById(line.itemId())
                    .orElseThrow(() -> new EntityNotFoundException(
                            "Item not found: " + line.itemId()));
            SupplierItem supplierItem = supplierItemRepository
                    .findBySupplierIdAndItemId(supplier.getId(), item.getId())
                    .orElseThrow(() -> new BusinessException(
                            item.getNameEn() + " is not supplied by " + supplier.getName()));

            PurchaseOrderItem poLine = new PurchaseOrderItem();
            poLine.setItem(item);
            poLine.setQtyOrdered(line.quantity().setScale(QUANTITY_SCALE, RoundingMode.HALF_UP));
            poLine.setQtyReceived(BigDecimal.ZERO.setScale(QUANTITY_SCALE));
            // R16: snapshot today's agreed price on the line.
            poLine.setUnitPrice(supplierItem.getUnitPrice());
            order.addItem(poLine);
        }
        order.recalculateTotal();

        purchaseOrderRepository.saveAndFlush(order);
        order.setPoNumber("PO-%d-%04d".formatted(
                LocalDate.now(clock.withZone(zone)).getYear(), order.getId()));
        return order;
    }

    /** One order per supplier, quantities straight from the reorder suggestions (R14). */
    public FromSuggestionsResponse createFromSuggestions(FromSuggestionsRequest req, Long userId) {
        List<ReorderSuggestionResponse> suggestions = forecastService.suggestions();
        Map<Long, List<ReorderSuggestionResponse>> bySupplier = new LinkedHashMap<>();
        List<String> skipped = new ArrayList<>();

        for (Long itemId : new LinkedHashSet<>(req.itemIds())) {
            ReorderSuggestionResponse suggestion = suggestions.stream()
                    .filter(row -> row.itemId().equals(itemId))
                    .findFirst()
                    .orElse(null);
            if (suggestion == null) {
                skipped.add("Item " + itemId + " needs no order");
                continue;
            }
            if (suggestion.supplierId() == null) {
                skipped.add(suggestion.nameEn() + " has no supplier");
                continue;
            }
            bySupplier.computeIfAbsent(suggestion.supplierId(), key -> new ArrayList<>())
                    .add(suggestion);
        }

        List<PurchaseOrderResponse> orders = new ArrayList<>();
        for (var entry : bySupplier.entrySet()) {
            List<PurchaseOrderLineRequest> lines = entry.getValue().stream()
                    .map(row -> new PurchaseOrderLineRequest(row.itemId(), row.suggestedQuantity()))
                    .toList();
            orders.add(create(new PurchaseOrderRequest(
                    entry.getKey(), null, "From reorder suggestions", lines), userId));
        }
        return new FromSuggestionsResponse(orders, skipped);
    }

    /** R17: under the threshold the order approves itself, otherwise it waits for the owner. */
    public PurchaseOrderResponse submit(Long id) {
        PurchaseOrder order = findDetail(id);
        BigDecimal threshold = settingsService.current().getApprovalThreshold();
        PurchaseOrderStatus next = order.getTotalAmount().compareTo(threshold) <= 0
                ? PurchaseOrderStatus.APPROVED
                : PurchaseOrderStatus.PENDING_APPROVAL;
        transition(order, next);
        return PurchaseOrderResponse.from(order);
    }

    public PurchaseOrderResponse approve(Long id, Long approverId) {
        PurchaseOrder order = findDetail(id);
        transition(order, PurchaseOrderStatus.APPROVED);
        order.setApprovedBy(userRepository.getReferenceById(approverId));
        return PurchaseOrderResponse.from(order);
    }

    public PurchaseOrderResponse reject(Long id) {
        PurchaseOrder order = findDetail(id);
        transition(order, PurchaseOrderStatus.CANCELLED);
        return PurchaseOrderResponse.from(order);
    }

    public PurchaseOrderResponse send(Long id) {
        PurchaseOrder order = findDetail(id);
        transition(order, PurchaseOrderStatus.SENT);
        return PurchaseOrderResponse.from(order);
    }

    public PurchaseOrderResponse cancel(Long id) {
        PurchaseOrder order = findDetail(id);
        transition(order, PurchaseOrderStatus.CANCELLED);
        return PurchaseOrderResponse.from(order);
    }

    /**
     * R18: deliveries go through StockService, so stock still only moves through
     * movements. Lines are received in item id order (R9 lock order).
     */
    public ReceiveResponse receive(Long id, ReceiveRequest req, Long userId) {
        PurchaseOrder order = findDetail(id);
        if (order.getStatus() != PurchaseOrderStatus.SENT
                && order.getStatus() != PurchaseOrderStatus.PARTIALLY_RECEIVED) {
            throw new ConflictException(
                    "A " + order.getStatus().name().replace('_', ' ').toLowerCase()
                            + " order cannot be received");
        }

        List<ReceiveLineRequest> lines = req.lines().stream()
                .sorted(Comparator.comparing(line -> itemIdOf(order, line)))
                .toList();

        List<String> warnings = new ArrayList<>();
        for (ReceiveLineRequest line : lines) {
            PurchaseOrderItem poLine = order.getItems().stream()
                    .filter(row -> row.getId().equals(line.poItemId()))
                    .findFirst()
                    .orElseThrow(() -> new BusinessException(
                            "That line does not belong to this order."));

            BigDecimal quantity = line.quantity().setScale(QUANTITY_SCALE, RoundingMode.HALF_UP);
            stockService.record(new CreateStockMovementRequest(
                            poLine.getItem().getId(),
                            StockMovementType.IN,
                            quantity,
                            null,
                            "Received on " + order.getPoNumber(),
                            line.expiryDate()),
                    userId, poLine.getId());

            poLine.setQtyReceived(poLine.getQtyReceived().add(quantity));
            if (poLine.getQtyReceived().compareTo(poLine.getQtyOrdered()) > 0) {
                warnings.add("Received more than ordered for " + poLine.getItem().getNameEn());
            }
        }

        boolean complete = order.getItems().stream().allMatch(PurchaseOrderItem::isFullyReceived);
        transition(order, complete
                ? PurchaseOrderStatus.RECEIVED
                : PurchaseOrderStatus.PARTIALLY_RECEIVED);

        return new ReceiveResponse(PurchaseOrderResponse.from(order), warnings);
    }

    private Long itemIdOf(PurchaseOrder order, ReceiveLineRequest line) {
        return order.getItems().stream()
                .filter(row -> row.getId().equals(line.poItemId()))
                .map(row -> row.getItem().getId())
                .findFirst()
                .orElse(0L);
    }

    private void transition(PurchaseOrder order, PurchaseOrderStatus next) {
        if (!order.getStatus().canTransitionTo(next)) {
            throw new ConflictException(
                    "Cannot change an order from " + pretty(order.getStatus()) + " to " + pretty(next));
        }
        order.setStatus(next);
    }

    private String pretty(PurchaseOrderStatus status) {
        return status.name().replace('_', ' ').toLowerCase();
    }

    private PurchaseOrder findDetail(Long id) {
        return purchaseOrderRepository.findDetailById(id)
                .orElseThrow(() -> new EntityNotFoundException("Purchase order not found: " + id));
    }

    private String trimToNull(String value) {
        return (value == null || value.isBlank()) ? null : value.trim();
    }
}
