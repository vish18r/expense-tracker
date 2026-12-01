package com.expensetracker.api.rest.transaction.dto;

import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;

/**
 * Response DTO summarizing income, expense, and per-category totals for a month.
 */
public record SummaryResponse(
        String month,
        BigDecimal income,
        BigDecimal expense,
        BigDecimal total,
        Map<UUID, BigDecimal> byCategory
) {
}
