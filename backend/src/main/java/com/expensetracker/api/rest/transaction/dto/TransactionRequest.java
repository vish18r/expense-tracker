package com.expensetracker.api.rest.transaction.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Request DTO for creating or updating a transaction. The three {@code sms*} fields are
 * optional and set only when this transaction is being imported from an SMS: when
 * {@code smsBody} is present, the server computes a fingerprint from it and skips saving a
 * repeat import of the same SMS instead of creating a duplicate row.
 */
public record TransactionRequest(
        @NotNull UUID categoryId,
        @NotNull @Pattern(regexp = "income|expense", message = "type must be 'income' or 'expense'") String type,
        @NotNull @DecimalMin(value = "0.01", message = "amount must be positive") BigDecimal amount,
        String note,
        String payment,
        @NotNull LocalDate transactionDate,
        String smsSender,
        String smsBody,
        Long smsReceivedAtEpochMillis
) {
}
