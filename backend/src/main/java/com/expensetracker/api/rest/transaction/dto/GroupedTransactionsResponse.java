package com.expensetracker.api.rest.transaction.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Transactions grouped into day sections (newest day first), paginated by day. Section labels
 * are "Today" / "Yesterday" / "27 Oct 2026" in Asia/Kolkata. {@code amount} is signed: negative
 * for expenses, positive for income.
 */
public record GroupedTransactionsResponse(
        List<DaySection> sections,
        int page,
        int size,
        int totalPages,
        long totalDays,
        boolean hasNext
) {

    public record DaySection(String label, LocalDate date, List<Item> items) {
    }

    public record Item(
            UUID id,
            String title,
            String subtitle,
            BigDecimal amount,
            String type,
            String category,
            UUID categoryId,
            String payment,
            String iconKey,
            String time
    ) {
    }
}
