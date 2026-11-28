package com.smartstock.smartstock_api.item;

import java.math.BigDecimal;

public record ItemResponse(
        Long id,
        String sku,
        String nameEn,
        String nameMs,
        String unit,
        Long categoryId,
        String categoryName,
        boolean perishable,
        BigDecimal quantity,
        BigDecimal safetyStock,
        BigDecimal targetLevel,
        int reviewDays,
        boolean active
) {
    public static ItemResponse from(Item item) {
        Category category = item.getCategory();
        return new ItemResponse(
                item.getId(),
                item.getSku(),
                item.getNameEn(),
                item.getNameMs(),
                item.getUnit(),
                category != null ? category.getId() : null,
                category != null ? category.getName() : null,
                item.isPerishable(),
                item.getQuantity(),
                item.getSafetyStock(),
                item.getTargetLevel(),
                item.getReviewDays(),
                item.isActive());
    }
}
