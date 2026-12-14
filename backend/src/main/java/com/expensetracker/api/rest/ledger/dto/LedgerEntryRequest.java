package com.expensetracker.api.rest.ledger.dto;

import com.expensetracker.domain.entity.ledger.LedgerDirection;
import com.expensetracker.domain.entity.ledger.LedgerEventType;
import com.expensetracker.domain.entity.ledger.LedgerSource;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;

/**
 * A new ledger line. The amount is always positive; the direction is derived from the event type
 * (UPI/CASH sale = CREDIT; settlement, refund, expense = DEBIT) and only needs to be sent for OTHER.
 * {@code idempotencyKey} is made on the phone (or the notification fingerprint) so a retry or double tap
 * never creates a second entry.
 */
public record LedgerEntryRequest(
        @NotNull LedgerEventType eventType,
        @NotNull @DecimalMin("0.01") @Digits(integer = 13, fraction = 2) BigDecimal amount,
        @Size(max = 200) String payerName,
        @Size(max = 500) String note,
        Instant occurredAt,
        LedgerDirection direction,
        LedgerSource source,
        @NotBlank @Size(max = 100) String idempotencyKey
) {
}
