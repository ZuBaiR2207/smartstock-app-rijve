package com.smartstock.smartstock_api.purchase;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.LocalDate;

public record ReceiveLineRequest(
        @NotNull Long poItemId,
        @NotNull
        @DecimalMin(value = "0.001", message = "Quantity must be greater than zero")
        @Digits(integer = 9, fraction = 3)
        BigDecimal quantity,
        LocalDate expiryDate
) {}
