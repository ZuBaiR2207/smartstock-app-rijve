package com.smartstock.smartstock_api.auth;

import com.smartstock.smartstock_api.user.Role;

public record MeResponse(Long id, String name, String email, Role role) {}
