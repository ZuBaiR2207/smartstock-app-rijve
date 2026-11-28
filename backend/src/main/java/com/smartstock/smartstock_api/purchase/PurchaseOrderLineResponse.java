package com.smartstock.smartstock_api.purchase;

import java.math.BigDecimal;

public record PurchaseOrderLineResponse(
        Long id,
        Long itemId,
        String nameEn,
        String nameMs,
        String unit,
        boolean perishable,
        BigDecimal qtyOrdered,
        BigDecimal qtyReceived,
        BigDecimal unitPrice,
        BigDecimal lineTotal
) {
    public static PurchaseOrderLineResponse from(PurchaseOrderItem line) {
        return new PurchaseOrderLineResponse(
                line.getId(),
                line.getItem().getId(),
                line.getItem().getNameEn(),
                line.getItem().getNameMs(),
                line.getItem().getUnit(),
                line.getItem().isPerishable(),
                line.getQtyOrdered(),
                line.getQtyReceived(),
                line.getUnitPrice(),
                line.lineTotal());
    }
}
