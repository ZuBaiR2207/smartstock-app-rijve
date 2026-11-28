package com.smartstock.smartstock_api.stock;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;

public record StockMovementResponse(
        Long id,
        Long itemId,
        String itemNameEn,
        String itemNameMs,
        String unit,
        StockMovementType type,
        BigDecimal quantity,
        BigDecimal quantityBefore,
        BigDecimal quantityAfter,
        String reasonCode,
        String note,
        LocalDate expiryDate,
        Long userId,
        String userName,
        OffsetDateTime createdAt
) {
    public static StockMovementResponse from(StockMovement movement) {
        return new StockMovementResponse(
                movement.getId(),
                movement.getItem().getId(),
                movement.getItem().getNameEn(),
                movement.getItem().getNameMs(),
                movement.getItem().getUnit(),
                movement.getType(),
                movement.getQuantity(),
                movement.getQuantityAfter().subtract(movement.getQuantity()),
                movement.getQuantityAfter(),
                movement.getReasonCode(),
                movement.getNote(),
                movement.getExpiryDate(),
                movement.getUser().getId(),
                movement.getUser().getName(),
                movement.getCreatedAt());
    }
}
