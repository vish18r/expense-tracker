package com.expensetracker.api.rest.admin.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** The super admin's own password and the reason for deleting another user. */
public record AdminDeleteUserRequest(
        @NotBlank @Size(max = 200) String password,
        @NotBlank @Size(max = 300) String reason
) {
}
