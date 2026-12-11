package com.expensetracker.api.rest.dashboard.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * Home-screen overview: running balance, the month's income/expense/savings, and the rolling
 * last-7-days spending (ending today, Asia/Kolkata) with its change versus the 7 days before.
 * {@code percentChangeVsLastWeek} is negative when spending fell, and null when the previous
 * 7 days had no spending to compare against.
 */
public record DashboardOverviewResponse(
        String month,
        BigDecimal balance,
        BigDecimal monthIncome,
        BigDecimal monthExpense,
        BigDecimal savingsThisMonth,
        BigDecimal spendingThisWeek,
        BigDecimal percentChangeVsLastWeek,
        LocalDate last7DaysStart,
        List<BigDecimal> dailySpendingLast7Days
) {
}
