package com.smartstock.smartstock_api.supplier;

public record SupplierResponse(
        Long id,
        String name,
        String phone,
        String email,
        String address,
        boolean active
) {
    public static SupplierResponse from(Supplier supplier) {
        return new SupplierResponse(
                supplier.getId(),
                supplier.getName(),
                supplier.getPhone(),
                supplier.getEmail(),
                supplier.getAddress(),
                supplier.isActive());
    }
}
