package com.expensetracker.api.rest.sync.dto;

import java.time.Instant;
import java.util.List;

/**
 * Response DTO for records changed since a given point in time, plus the server's current
 * time so the client can use it as the {@code since} value on its next pull.
 */
public record SyncPullResponse(
        List<CategorySyncItem> categories,
        List<TransactionSyncItem> transactions,
        Instant serverTime,
        String nextCursor
) {
}
