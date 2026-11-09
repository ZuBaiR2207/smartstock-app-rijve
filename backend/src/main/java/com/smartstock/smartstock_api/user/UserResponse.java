package com.smartstock.smartstock_api.user;

import java.time.OffsetDateTime;

public record UserResponse(
        Long id,
        String name,
        String email,
        Role role,
        boolean active,
        OffsetDateTime createdAt
) {
    public static UserResponse from(User u) {
        return new UserResponse(
                u.getId(), u.getName(), u.getEmail(),
                u.getRole(), u.isActive(), u.getCreatedAt());
    }
}
