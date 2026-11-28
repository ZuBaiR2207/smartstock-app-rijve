package com.smartstock.smartstock_api.item;

import java.util.List;

public record ItemImportResponse(
        int imported,
        List<RowError> errors
) {
    public record RowError(int line, String message) {}
}
