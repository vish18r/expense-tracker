package com.expensetracker.api.rest.receipt.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

/** Best-effort guesses; any field is null when it could not be found. */
public record ReceiptParseResponse(String merchant, BigDecimal amount, LocalDate date) {
}
