package com.smartstock.smartstock_api.report;

import java.math.BigDecimal;
import java.time.LocalDate;

public record ExpiringItemResponse(
        Long itemId,
        String nameEn,
        String nameMs,
        String unit,
        BigDecimal quantity,
        LocalDate expiryDate
) {}
