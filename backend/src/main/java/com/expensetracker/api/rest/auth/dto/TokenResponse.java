package com.expensetracker.api.rest.auth.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Login/registration response. {@code mustChangePassword} and {@code role} are additive: older clients
 * only read {@code token}.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record TokenResponse(String token, Boolean mustChangePassword, String role) {

    public TokenResponse(String token) {
        this(token, null, null);
    }
}
