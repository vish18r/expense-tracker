package com.expensetracker.api.rest.user.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

/**
 * Request DTO for confirming ownership of a candidate reminder-email address with its OTP code.
 */
public record VerifyReminderEmailRequest(
        @NotBlank @Email String email,
        @NotBlank @Pattern(regexp = "\\d{6}", message = "code must be 6 digits") String code
) {
}
