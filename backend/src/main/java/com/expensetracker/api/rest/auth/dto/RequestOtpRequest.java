package com.expensetracker.api.rest.auth.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

/**
 * Request DTO for initiating an OTP send to an email address.
 */
public record RequestOtpRequest(
        @NotBlank @Email String email
) {
}
