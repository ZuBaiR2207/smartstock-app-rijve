package com.smartstock.smartstock_api.purchase;

import jakarta.validation.constraints.NotEmpty;

import java.util.List;

public record FromSuggestionsRequest(
        @NotEmpty(message = "Choose at least one item") List<Long> itemIds
) {}
