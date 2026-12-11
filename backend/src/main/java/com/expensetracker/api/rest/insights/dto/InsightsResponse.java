package com.expensetracker.api.rest.insights.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Range analytics for the Insights screen. {@code bucket} is DAY (7D, 1M), WEEK (3M) or MONTH
 * (1Y, ALL); {@code series} has one point per bucket, zero-filled so charts are continuous.
 */
public record InsightsResponse(
        String type,
        String range,
        String bucket,
        LocalDate from,
        LocalDate to,
        BigDecimal total,
        List<SeriesPoint> series,
        List<CategoryShare> spendingByCategory
) {

    /** One chart point: {@code date} is the bucket's first day. */
    public record SeriesPoint(String label, LocalDate date, BigDecimal amount) {
    }

    /** One category's share of the total; the grouped remainder has a null id and name "Other". */
    public record CategoryShare(UUID categoryId, String category, String iconKey, BigDecimal amount,
                                BigDecimal percent) {
    }
}
