package com.smartstock.smartstock_api.supplier;

import java.math.BigDecimal;

public record SupplierItemResponse(
        Long id,
        Long supplierId,
        String supplierName,
        Long itemId,
        String itemNameEn,
        String unit,
        BigDecimal unitPrice,
        int leadTimeDays,
        BigDecimal packSize,
        BigDecimal minOrderQty,
        boolean preferred
) {
    public static SupplierItemResponse from(SupplierItem supplierItem) {
        return new SupplierItemResponse(
                supplierItem.getId(),
                supplierItem.getSupplier().getId(),
                supplierItem.getSupplier().getName(),
                supplierItem.getItem().getId(),
                supplierItem.getItem().getNameEn(),
                supplierItem.getItem().getUnit(),
                supplierItem.getUnitPrice(),
                supplierItem.getLeadTimeDays(),
                supplierItem.getPackSize(),
                supplierItem.getMinOrderQty(),
                supplierItem.isPreferred());
    }
}
