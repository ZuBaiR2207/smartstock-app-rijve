package com.smartstock.smartstock_api.purchase;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.List;

public record PurchaseOrderRequest(
        @NotNull Long supplierId,
        LocalDate expectedDate,
        @Size(max = 500) String notes,
        @NotEmpty(message = "An order needs at least one line")
        List<@Valid PurchaseOrderLineRequest> lines
) {}
