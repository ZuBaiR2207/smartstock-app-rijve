package com.smartstock.smartstock_api.report;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record WasteReportResponse(
        LocalDate from,
        LocalDate to,
        BigDecimal totalQty,
        BigDecimal totalValue,
        List<ReportSummaryResponse.WasteReasonRow> byReason,
        List<DailyRow> byDay
) {
    public record DailyRow(LocalDate date, BigDecimal quantity, BigDecimal value) {}
}
