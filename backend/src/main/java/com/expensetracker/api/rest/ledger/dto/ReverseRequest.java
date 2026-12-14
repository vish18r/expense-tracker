package com.expensetracker.api.rest.ledger.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Reverses an entry. {@code correction} is the optional new, correct entry saved in the same transaction. */
public record ReverseRequest(
        @NotBlank @Size(max = 500) String reason,
        @Valid LedgerEntryRequest correction
) {
}
