package com.smartstock.smartstock_api.purchase;

import java.util.List;

public record AutoReorderResponse(
        List<PurchaseOrderResponse> drafted,
        List<String> skipped
) {}
