package com.expensetracker.api.rest.admin.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Creates a STAFF account. The temporary password must be changed at first login. */
public record CreateStaffRequest(
        @NotBlank @Size(max = 100) String name,
        @NotBlank @Size(max = 20) String phone,
        @NotBlank @Email @Size(max = 150) String email,
        @NotBlank @Size(max = 128) String temporaryPassword
) {
}
