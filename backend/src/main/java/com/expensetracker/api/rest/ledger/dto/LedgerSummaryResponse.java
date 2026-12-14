package com.expensetracker.api.rest.ledger.dto;

import java.time.LocalDate;

public record LedgerSummaryResponse(LocalDate date, LedgerTotals totals) {
}
