package com.smartstock.smartstock_api.supplier;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record SupplierItemRequest(
        @NotNull Long supplierId,
        @NotNull Long itemId,
        @NotNull @DecimalMin(value = "0", message = "Price cannot be negative")
        @Digits(integer = 10, fraction = 2) BigDecimal unitPrice,
        @NotNull @Min(value = 0, message = "Lead time cannot be negative") Integer leadTimeDays,
        @NotNull @DecimalMin(value = "0.001", message = "Pack size must be greater than zero")
        @Digits(integer = 9, fraction = 3) BigDecimal packSize,
        @NotNull @DecimalMin(value = "0", message = "Minimum order cannot be negative")
        @Digits(integer = 9, fraction = 3) BigDecimal minOrderQty,
        @NotNull Boolean preferred
) {}
