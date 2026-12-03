package com.expensetracker.api.rest.transaction.dto;

import jakarta.validation.constraints.NotNull;

import java.util.List;
import java.util.UUID;

/**
 * Request DTO for POST /api/transactions/duplicates/remove. {@code confirm} must be true, and
 * only rows that share an exact SMS fingerprint with at least one other row are ever removed --
 * the oldest row in each such group is always kept.
 */
public record DuplicateRemoveRequest(@NotNull List<UUID> transactionIds, boolean confirm) {
}
