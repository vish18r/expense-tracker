package com.expensetracker.api.rest.auth.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

/**
 * Request DTO for creating a new password-based account, before email verification.
 */
public record RegisterRequest(
        @NotBlank String firstName,
        @NotBlank String lastName,
        @NotBlank @Email String email,
        @NotBlank @Pattern(regexp = "[6-9][0-9]{9}", message = "mobile must be a 10-digit Indian number starting with 6-9")
        String mobile,
        @NotBlank
        @Pattern(regexp = ".{4,}", message = "password must be at least 4 characters")
        String password,
        @jakarta.validation.constraints.Size(max=120) String shopName,
        /** True when the app did not verify the email with an OTP; the account is then created without one. */
        Boolean skipEmailVerification
) {
    public RegisterRequest(String firstName,String lastName,String email,String mobile,String password) {
        this(firstName,lastName,email,mobile,password,null,null);
    }
}
