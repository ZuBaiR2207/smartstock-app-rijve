package com.smartstock.smartstock_api.forecast;

import java.math.BigDecimal;
import java.time.LocalDate;

public record ForecastEvaluationResponse(
        Long itemId,
        String itemName,
        String method,
        BigDecimal mae,
        BigDecimal mape,
        LocalDate periodFrom,
        LocalDate periodTo
) {}
