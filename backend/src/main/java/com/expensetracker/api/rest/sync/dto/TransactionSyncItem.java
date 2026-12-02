package com.expensetracker.api.rest.sync.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * A single transaction record as sent by or returned to a syncing client.
 * {@code id} is null on push for a brand-new local record; the server assigns one.
 */
public record TransactionSyncItem(
        UUID id,
        UUID categoryId,
        String type,
        BigDecimal amount,
        String note,
        String payment,
        LocalDate transactionDate,
        boolean deleted,
        Instant updatedAt,
        String receiptData,
        String receiptMimeType
) {
}
