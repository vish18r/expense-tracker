package com.expensetracker.api.rest.sync.dto;

import com.expensetracker.api.rest.category.dto.CategoryResponse;
import com.expensetracker.api.rest.transaction.dto.TransactionResponse;
import java.time.Instant;
import java.util.List;

/**
 * Response DTO exporting all of a user's current (non-deleted) categories and transactions.
 */
public record BackupResponse(
        List<CategoryResponse> categories,
        List<TransactionResponse> transactions,
        Instant exportedAt
) {
}
