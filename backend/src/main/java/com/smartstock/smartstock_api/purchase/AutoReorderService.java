package com.smartstock.smartstock_api.purchase;

import com.smartstock.smartstock_api.common.BusinessException;
import com.smartstock.smartstock_api.forecast.ForecastService;
import com.smartstock.smartstock_api.forecast.ReorderSuggestionResponse;
import com.smartstock.smartstock_api.user.Role;
import com.smartstock.smartstock_api.user.User;
import com.smartstock.smartstock_api.user.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Turns the reorder list into DRAFT purchase orders without anyone asking, so the manager
 * starts the day with the orders already written and only has to review and send them.
 * Nothing is submitted or sent from here: R17 keeps a person in the approval path.
 */
@Service
public class AutoReorderService {

    /** Statuses whose lines already cover an item, so it must not be ordered again (R15). */
    private static final EnumSet<PurchaseOrderStatus> COVERING = EnumSet.of(
            PurchaseOrderStatus.DRAFT,
            PurchaseOrderStatus.PENDING_APPROVAL,
            PurchaseOrderStatus.APPROVED,
            PurchaseOrderStatus.SENT,
            PurchaseOrderStatus.PARTIALLY_RECEIVED);

    private static final String NOTE = "Drafted automatically from the reorder list";

    private final ForecastService forecastService;
    private final PurchaseOrderService purchaseOrderService;
    private final PurchaseOrderItemRepository purchaseOrderItemRepository;
    private final UserRepository userRepository;
    private final Clock clock;
    private final ZoneId zone;

    public AutoReorderService(ForecastService forecastService,
                              PurchaseOrderService purchaseOrderService,
                              PurchaseOrderItemRepository purchaseOrderItemRepository,
                              UserRepository userRepository,
                              Clock clock,
                              @Value("${app.timezone:Asia/Kuala_Lumpur}") String timezone) {
        this.forecastService = forecastService;
        this.purchaseOrderService = purchaseOrderService;
        this.purchaseOrderItemRepository = purchaseOrderItemRepository;
        this.userRepository = userRepository;
        this.clock = clock;
        this.zone = ZoneId.of(timezone);
    }

    @Transactional
    public AutoReorderResponse draftMissingOrders() {
        // A draft needs to say who wrote it; the owner stands in for "the system".
        User owner = userRepository.findFirstByRoleAndActiveTrueOrderByIdAsc(Role.OWNER)
                .orElseThrow(() -> new BusinessException(
                        "Automatic ordering needs an active owner account to record who drafted the order."));

        Set<Long> covered = new HashSet<>(
                purchaseOrderItemRepository.findItemIdsInOpenOrders(COVERING));

        Map<Long, List<ReorderSuggestionResponse>> bySupplier = new LinkedHashMap<>();
        Map<Long, Integer> leadTimeBySupplier = new HashMap<>();
        List<String> skipped = new ArrayList<>();

        for (ReorderSuggestionResponse row : forecastService.suggestions()) {
            if (covered.contains(row.itemId())) {
                skipped.add(row.nameEn() + " is already on an open order");
                continue;
            }
            if (row.supplierId() == null) {
                skipped.add(row.nameEn() + " has no supplier");
                continue;
            }
            bySupplier.computeIfAbsent(row.supplierId(), id -> new ArrayList<>()).add(row);
            leadTimeBySupplier.merge(row.supplierId(),
                    row.leadTimeDays() == null ? 1 : row.leadTimeDays(), Math::max);
        }

        LocalDate today = LocalDate.now(clock.withZone(zone));
        List<PurchaseOrderResponse> drafted = new ArrayList<>();
        for (var entry : bySupplier.entrySet()) {
            List<PurchaseOrderLineRequest> lines = entry.getValue().stream()
                    .map(row -> new PurchaseOrderLineRequest(row.itemId(), row.suggestedQuantity()))
                    .toList();
            drafted.add(purchaseOrderService.create(new PurchaseOrderRequest(
                    entry.getKey(),
                    today.plusDays(leadTimeBySupplier.get(entry.getKey())),
                    NOTE,
                    lines), owner.getId()));
        }
        return new AutoReorderResponse(drafted, skipped);
    }
}
