package com.expensetracker.api.rest.ledger.dto;

import java.time.LocalDate;
import java.util.List;

public record LedgerTodayResponse(LocalDate date, List<LedgerEntryResponse> entries, LedgerTotals totals) {
}
