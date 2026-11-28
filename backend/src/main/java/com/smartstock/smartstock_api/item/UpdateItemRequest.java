package com.smartstock.smartstock_api.item;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

// Quantity is absent on purpose: R2 allows quantity changes only through stock movements.
public record UpdateItemRequest(
        @NotBlank @Size(max = 60) String sku,
        @NotBlank @Size(max = 200) String nameEn,
        @Size(max = 200) String nameMs,
        @NotBlank @Size(max = 20) String unit,
        Long categoryId,
        @NotNull Boolean perishable,
        @DecimalMin(value = "0", message = "Safety stock cannot be negative")
        @Digits(integer = 9, fraction = 3) BigDecimal safetyStock,
        @DecimalMin(value = "0", message = "Target level cannot be negative")
        @Digits(integer = 9, fraction = 3) BigDecimal targetLevel,
        @Min(value = 1, message = "Review days must be at least 1") Integer reviewDays
) {}
