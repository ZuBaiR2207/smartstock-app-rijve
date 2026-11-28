package com.smartstock.smartstock_api.item;

import java.util.List;

public record ItemPageResponse(
        List<ItemResponse> items,
        int page,
        int size,
        long totalElements,
        int totalPages
) {}
