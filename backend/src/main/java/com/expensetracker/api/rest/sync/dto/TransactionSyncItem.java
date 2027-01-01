package com.expensetracker.api.rest.sync.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * A single transaction record as sent by or returned to a syncing client.
 * {@code id} is null on push for a brand-new local record; the server assigns one.
 * The three {@code sms*} fields are optional and set only when pushing a transaction that was
 * imported from an SMS: the server computes a fingerprint from them and skips saving a repeat
 * import of the same SMS instead of creating a duplicate row. They are always null on pull --
 * the raw SMS body isn't persisted server-side, only its fingerprint.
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
        String receiptMimeType,
        String smsSender,
        String smsBody,
        Long smsReceivedAtEpochMillis,
        String categoryName
) {
}
