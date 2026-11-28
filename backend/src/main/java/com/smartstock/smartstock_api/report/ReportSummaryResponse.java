package com.smartstock.smartstock_api.report;

import java.math.BigDecimal;
import java.util.List;

public record ReportSummaryResponse(
        BigDecimal stockValue,
        BigDecimal wasteQtyThisMonth,
        BigDecimal wasteValueThisMonth,
        long lowStockCount,
        long pendingApprovalCount,
        long openOrderCount,
        long expiringSoonCount,
        List<LowStockRow> lowStock,
        List<WasteReasonRow> wasteByReason
) {
    public record LowStockRow(
            Long itemId,
            String sku,
            String nameEn,
            String unit,
            BigDecimal quantity,
            BigDecimal safetyStock
    ) {}

    public record WasteReasonRow(String reasonCode, BigDecimal quantity) {}
}
