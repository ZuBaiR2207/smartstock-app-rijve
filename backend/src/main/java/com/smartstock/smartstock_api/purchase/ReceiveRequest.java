package com.smartstock.smartstock_api.purchase;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;

import java.util.List;

public record ReceiveRequest(
        @NotEmpty(message = "Choose at least one line to receive")
        List<@Valid ReceiveLineRequest> lines
) {}
