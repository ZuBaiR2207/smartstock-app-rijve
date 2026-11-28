package com.smartstock.smartstock_api.settings;

import java.math.BigDecimal;

public record SettingsResponse(
        BigDecimal approvalThreshold,
        int forecastDays,
        int defaultSafetyDays
) {
    public static SettingsResponse from(Settings settings) {
        return new SettingsResponse(
                settings.getApprovalThreshold(),
                settings.getForecastDays(),
                settings.getDefaultSafetyDays());
    }
}
