package com.expensetracker.api.rest.budget.dto;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * A budget with its spending for {@code month} (YYYY-MM). {@code remaining} never goes below
 * zero, {@code percentUsed} can exceed 100, and {@code atRisk} is true at 80% or more.
 */
public record BudgetResponse(
        UUID id,
        String category,
        BigDecimal monthlyLimit,
        String month,
        BigDecimal spent,
        BigDecimal remaining,
        BigDecimal percentUsed,
        boolean atRisk
) {
}
