package com.smartstock.smartstock_api.stock;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;

public record CreateStockMovementRequest(
        @NotNull Long itemId,
        @NotNull StockMovementType type,
        @NotNull
        @DecimalMin(value = "0.001", message = "Quantity must be greater than zero")
        @Digits(integer = 9, fraction = 3)
        BigDecimal quantity,
        @Size(max = 30) String reasonCode,
        @Size(max = 255) String note,
        LocalDate expiryDate
) {}
