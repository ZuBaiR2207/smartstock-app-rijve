package com.smartstock.smartstock_api.supplier;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record SupplierRequest(
        @NotBlank @Size(max = 150) String name,
        @Size(max = 40) String phone,
        @Email @Size(max = 150) String email,
        @Size(max = 255) String address
) {}
