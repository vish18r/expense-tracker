package com.expensetracker.api.rest.dashboard.dto;

import java.math.BigDecimal;

/**
 * One month's income and expense totals, as a single point in the dashboard's trend chart.
 */
public record TrendItem(String month, BigDecimal income, BigDecimal expense) {
}
