package com.expensetracker.api.rest.category.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

/**
 * Request DTO for creating or updating a category.
 */
public record CategoryRequest(
        @NotBlank String name,
        @NotBlank @Pattern(regexp = "income|expense", message = "type must be 'income' or 'expense'") String type
) {
}
