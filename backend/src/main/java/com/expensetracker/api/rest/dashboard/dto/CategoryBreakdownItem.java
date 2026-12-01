package com.expensetracker.api.rest.dashboard.dto;

import java.math.BigDecimal;

/**
 * A single category's expense total and share of the month's total expense.
 */
public record CategoryBreakdownItem(String category, BigDecimal total, BigDecimal percent) {
}
