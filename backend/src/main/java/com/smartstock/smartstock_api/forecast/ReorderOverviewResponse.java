package com.smartstock.smartstock_api.forecast;

import java.math.BigDecimal;
import java.time.LocalDate;

public record ReorderOverviewResponse(
        Long itemId,
        BigDecimal averageDailyUsage,
        BigDecimal reorderPoint,
        BigDecimal onOrder,
        BigDecimal suggestedQuantity,
        boolean enoughData,
        LocalDate nextExpiry,
        boolean expiringSoon
) {}
