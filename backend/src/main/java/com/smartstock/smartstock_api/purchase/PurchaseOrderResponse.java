package com.smartstock.smartstock_api.purchase;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

public record PurchaseOrderResponse(
        Long id,
        String poNumber,
        Long supplierId,
        String supplierName,
        PurchaseOrderStatus status,
        LocalDate expectedDate,
        BigDecimal totalAmount,
        String notes,
        String createdByName,
        String approvedByName,
        OffsetDateTime createdAt,
        List<PurchaseOrderLineResponse> items
) {
    public static PurchaseOrderResponse from(PurchaseOrder po) {
        return new PurchaseOrderResponse(
                po.getId(),
                po.getPoNumber(),
                po.getSupplier().getId(),
                po.getSupplier().getName(),
                po.getStatus(),
                po.getExpectedDate(),
                po.getTotalAmount(),
                po.getNotes(),
                po.getCreatedBy().getName(),
                po.getApprovedBy() != null ? po.getApprovedBy().getName() : null,
                po.getCreatedAt(),
                po.getItems().stream().map(PurchaseOrderLineResponse::from).toList());
    }
}
