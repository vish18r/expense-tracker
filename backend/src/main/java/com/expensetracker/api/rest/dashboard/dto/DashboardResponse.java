package com.expensetracker.api.rest.dashboard.dto;

import java.math.BigDecimal;
import java.util.List;

/**
 * Response DTO for the authenticated user's dashboard: a month's totals, savings rate,
 * average daily spend, top expense categories, and a multi-month trend.
 */
public record DashboardResponse(
        String month,
        BigDecimal income,
        BigDecimal expense,
        BigDecimal net,
        BigDecimal savingsRatePercent,
        BigDecimal averageDailySpend,
        int daysCounted,
        List<CategoryBreakdownItem> byCategory,
        List<TrendItem> trend
) {
}
