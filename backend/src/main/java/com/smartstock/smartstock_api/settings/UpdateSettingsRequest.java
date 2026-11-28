package com.smartstock.smartstock_api.settings;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record UpdateSettingsRequest(
        @NotNull @DecimalMin(value = "0", message = "Threshold cannot be negative")
        @Digits(integer = 10, fraction = 2) BigDecimal approvalThreshold,
        @NotNull @Min(value = 1, message = "Forecast days must be at least 1") Integer forecastDays,
        @NotNull @Min(value = 0, message = "Safety days cannot be negative") Integer defaultSafetyDays
) {}
