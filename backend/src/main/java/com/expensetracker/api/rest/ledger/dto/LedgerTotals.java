package com.expensetracker.api.rest.ledger.dto;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/**
 * Totals for a window. {@code sales} counts UPI and cash sales only (settlements are excluded, and a reversal of
 * a sale is subtracted); {@code net} is credits minus debits. {@code byUser} is only filled for the super admin.
 */
public record LedgerTotals(
        BigDecimal credits, BigDecimal debits, BigDecimal net, BigDecimal sales, long paymentCount,
        List<EventTotal> byEventType, List<UserTotal> byUser
) {
    public record EventTotal(String eventType, BigDecimal credits, BigDecimal debits, long count) {
    }

    public record UserTotal(UUID userId, String name, BigDecimal credits, BigDecimal debits, BigDecimal net,
                            BigDecimal sales, long count) {
    }
}
