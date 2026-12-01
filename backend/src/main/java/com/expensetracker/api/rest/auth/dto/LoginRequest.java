package com.expensetracker.api.rest.auth.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * Request DTO for password-based login, identified by email or mobile number.
 */
public record LoginRequest(
        @NotBlank String identifier,
        @NotBlank String password
) {
}
