package com.smartstock.smartstock_api.forecast;

import java.math.BigDecimal;

public record ReorderSuggestionResponse(
        Long itemId,
        String sku,
        String nameEn,
        String nameMs,
        String unit,
        BigDecimal quantity,
        BigDecimal safetyStock,
        BigDecimal targetLevel,
        BigDecimal averageDailyUsage,
        BigDecimal reorderPoint,
        int usageDays,
        boolean enoughData,
        BigDecimal suggestedQuantity,
        Long supplierId,
        String supplierName,
        BigDecimal unitPrice,
        Integer leadTimeDays,
        BigDecimal packSize,
        BigDecimal onOrder,
        boolean hasSupplier
) {}
