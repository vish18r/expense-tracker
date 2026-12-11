package com.expensetracker.api.rest.transaction.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Detail view of one transaction: every field of {@link TransactionResponse} plus the category
 * name, display time (Asia/Kolkata), a short reference, the payee and an icon key. {@code payee}
 * is only known for SMS-imported transactions (the SMS sender) and is null otherwise.
 */
public record TransactionDetailResponse(
        UUID id,
        UUID categoryId,
        String category,
        String type,
        BigDecimal amount,
        BigDecimal signedAmount,
        String note,
        String payment,
        String payee,
        LocalDate transactionDate,
        String time,
        String reference,
        String iconKey,
        Instant createdAt,
        Instant updatedAt
) {
}
