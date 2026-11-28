package com.smartstock.smartstock_api.stock;

import com.smartstock.smartstock_api.common.BusinessException;
import com.smartstock.smartstock_api.common.ConflictException;
import com.smartstock.smartstock_api.item.Item;
import com.smartstock.smartstock_api.item.ItemRepository;
import com.smartstock.smartstock_api.user.UserRepository;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
@Transactional
public class StockService {

    // DESIGN.md section 7: the waste reason choices, which the report groups by.
    public static final Set<String> WASTE_REASONS =
            Set.of("SPOILED", "EXPIRED", "PREP_LOSS", "DROPPED", "OTHER");

    private static final int QUANTITY_SCALE = 3;

    private final ItemRepository itemRepository;
    private final StockMovementRepository stockMovementRepository;
    private final UserRepository userRepository;

    public StockService(ItemRepository itemRepository,
                        StockMovementRepository stockMovementRepository,
                        UserRepository userRepository) {
        this.itemRepository = itemRepository;
        this.stockMovementRepository = stockMovementRepository;
        this.userRepository = userRepository;
    }

    /**
     * R2: the only way an item's quantity changes. The item row is locked for the
     * duration of the transaction (R9), so concurrent entries see each other's result.
     */
    public StockMovementResponse record(CreateStockMovementRequest req, Long userId) {
        return record(req, userId, null);
    }

    /** Same rules, plus the purchase order line the goods arrived against. */
    public StockMovementResponse record(CreateStockMovementRequest req, Long userId, Long poItemId) {
        if (req.type() != StockMovementType.IN && poItemId != null) {
            throw new BusinessException("Only received stock can be linked to an order.");
        }
        if (req.type() == StockMovementType.ADJUST) {
            throw new BusinessException("Stock counts are recorded from the stock count screen.");
        }

        Item item = itemRepository.findByIdForUpdate(req.itemId())
                .orElseThrow(() -> new EntityNotFoundException("Item not found: " + req.itemId()));

        if (!item.isActive()) {
            throw new ConflictException("This item is no longer active: " + item.getNameEn());
        }

        BigDecimal quantity = req.quantity().setScale(QUANTITY_SCALE, RoundingMode.HALF_UP);
        String reasonCode = normalizeCode(req.reasonCode());
        validate(req, item, reasonCode);

        BigDecimal delta = req.type() == StockMovementType.IN ? quantity : quantity.negate();
        BigDecimal after = item.getQuantity().add(delta).setScale(QUANTITY_SCALE, RoundingMode.HALF_UP);

        // R1: the table has a CHECK for this too, but the message should say what is left.
        if (after.signum() < 0) {
            throw new ConflictException(
                    "Only " + plain(item.getQuantity()) + " " + item.getUnit() + " left");
        }

        item.setQuantity(after);

        StockMovement movement = new StockMovement(
                item,
                req.type(),
                delta,
                after,
                reasonCode,
                trimToNull(req.note()),
                req.type() == StockMovementType.IN ? req.expiryDate() : null,
                userRepository.getReferenceById(userId),
                poItemId);

        return StockMovementResponse.from(stockMovementRepository.save(movement));
    }

    @Transactional(readOnly = true)
    public List<StockMovementResponse> history(Long itemId, StockMovementType type,
                                               Long userId, int limit) {
        return stockMovementRepository
                .findRecent(itemId, type, userId, PageRequest.of(0, limit)).stream()
                .map(StockMovementResponse::from)
                .toList();
    }

    /**
     * R5/R11: a manager's stock count corrects the quantity with an ADJUST movement.
     * The delta is derived from the counted quantity, never entered by hand.
     */
    public StockMovementResponse recordCount(StockCountRequest req, Long userId) {
        Item item = itemRepository.findByIdForUpdate(req.itemId())
                .orElseThrow(() -> new EntityNotFoundException("Item not found: " + req.itemId()));

        if (!item.isActive()) {
            throw new ConflictException("This item is no longer active: " + item.getNameEn());
        }

        String reasonCode = normalizeCode(req.reasonCode());
        if (reasonCode == null) {
            throw new BusinessException("A reason is required for a stock count.");
        }

        BigDecimal counted = req.countedQuantity().setScale(QUANTITY_SCALE, RoundingMode.HALF_UP);
        BigDecimal delta = counted.subtract(item.getQuantity());
        if (delta.signum() == 0) {
            throw new BusinessException(
                    "The counted quantity matches the system quantity, so there is nothing to adjust.");
        }

        item.setQuantity(counted);

        StockMovement movement = new StockMovement(
                item,
                StockMovementType.ADJUST,
                delta,
                counted,
                reasonCode,
                trimToNull(req.note()),
                null,
                userRepository.getReferenceById(userId));

        return StockMovementResponse.from(stockMovementRepository.save(movement));
    }

    private void validate(CreateStockMovementRequest req, Item item, String reasonCode) {
        // R5/R11: waste and adjustments must say why they happened.
        if (req.type() == StockMovementType.WASTE) {
            if (reasonCode == null) {
                throw new BusinessException("A reason is required for waste.");
            }
            if (!WASTE_REASONS.contains(reasonCode)) {
                throw new BusinessException("Unknown waste reason: " + reasonCode);
            }
        }

        // R12: perishables need an expiry date when received.
        if (req.type() == StockMovementType.IN && item.isPerishable() && req.expiryDate() == null) {
            throw new BusinessException("An expiry date is required for " + item.getNameEn());
        }
    }

    private String normalizeCode(String reasonCode) {
        if (reasonCode == null || reasonCode.isBlank()) return null;
        return reasonCode.trim().toUpperCase(Locale.ROOT);
    }

    private String trimToNull(String value) {
        return (value == null || value.isBlank()) ? null : value.trim();
    }

    private String plain(BigDecimal value) {
        return value.stripTrailingZeros().toPlainString();
    }
}
