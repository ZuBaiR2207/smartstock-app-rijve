package com.smartstock.smartstock_api.purchase;

import java.util.List;

public record ReceiveResponse(
        PurchaseOrderResponse order,
        List<String> warnings
) {}
