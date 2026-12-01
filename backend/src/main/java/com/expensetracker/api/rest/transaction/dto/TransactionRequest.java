package com.expensetracker.api.rest.transaction.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Request DTO for creating or updating a transaction.
 */
public record TransactionRequest(
        @NotNull UUID categoryId,
        @NotNull @Pattern(regexp = "income|expense", message = "type must be 'income' or 'expense'") String type,
        @NotNull @DecimalMin(value = "0.01", message = "amount must be positive") BigDecimal amount,
        String note,
        String payment,
        @NotNull LocalDate transactionDate
) {
}
