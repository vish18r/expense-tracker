package com.expensetracker.api.rest.transaction.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * Request DTO for parsing a short free-text phrase into transaction fields.
 */
public record QuickEntryRequest(@NotBlank String text) {
}
