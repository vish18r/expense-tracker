package com.expensetracker.api.rest.profile.dto;

import java.math.BigDecimal;

/** {@code totalSavedThisMonth} is this month's income minus expenses (negative when overspent). */
public record StatsResponse(BigDecimal balance, BigDecimal totalSavedThisMonth, BigDecimal monthIncome,
                            BigDecimal monthExpense, String initials) {
}
