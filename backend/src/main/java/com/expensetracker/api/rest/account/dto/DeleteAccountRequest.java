package com.expensetracker.api.rest.account.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** The account owner's re-authentication and the typed confirmation. */
public record DeleteAccountRequest(
        @NotBlank @Size(max = 200) String currentPassword,
        @NotBlank @Size(max = 20) String confirm
) {
}
