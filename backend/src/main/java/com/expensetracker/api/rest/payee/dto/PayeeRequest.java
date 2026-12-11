package com.expensetracker.api.rest.payee.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record PayeeRequest(
        @NotBlank @Size(max = 200) String raw,
        @NotBlank @Size(max = 100) String displayName
) {
}
