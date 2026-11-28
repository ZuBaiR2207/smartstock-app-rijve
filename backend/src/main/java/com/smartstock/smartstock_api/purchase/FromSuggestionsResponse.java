package com.smartstock.smartstock_api.purchase;

import java.util.List;

public record FromSuggestionsResponse(
        List<PurchaseOrderResponse> orders,
        List<String> skippedItems
) {}
