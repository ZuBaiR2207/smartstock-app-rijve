package com.smartstock.smartstock_api.auth;

public record AuthResponse(String token, long expiresIn) {}
