package com.expensetracker.api.rest.sync.dto;

import java.util.List;

/**
 * Request DTO for pushing a batch of locally changed categories and transactions.
 */
public record SyncPushRequest(
        List<CategorySyncItem> categories,
        List<TransactionSyncItem> transactions
) {
}
