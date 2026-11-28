package com.smartstock.smartstock_api.stock;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record StockCountRequest(
        @NotNull Long itemId,
        @NotNull
        @DecimalMin(value = "0", message = "Counted quantity cannot be negative")
        @Digits(integer = 9, fraction = 3)
        BigDecimal countedQuantity,
        @NotBlank @Size(max = 30) String reasonCode,
        @Size(max = 255) String note
) {}
