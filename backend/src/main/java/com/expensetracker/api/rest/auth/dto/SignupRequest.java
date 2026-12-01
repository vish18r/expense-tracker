package com.expensetracker.api.rest.auth.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

/**
 * Request DTO for first-time account creation, before OTP verification.
 */
public record SignupRequest(
        @NotBlank String firstName,
        @NotBlank String lastName,
        @NotBlank @Email String email,
        @NotBlank @Pattern(regexp = "\\+?[0-9]{7,15}", message = "phoneNumber must be 7 to 15 digits, optionally starting with +")
        String phoneNumber
) {
}
