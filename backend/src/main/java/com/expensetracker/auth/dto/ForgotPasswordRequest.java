package com.expensetracker.auth.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * Request DTO for initiating a password reset, identified by email or mobile number.
 */
public record ForgotPasswordRequest(@NotBlank String identifier) {
}
