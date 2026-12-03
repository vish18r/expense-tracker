package com.expensetracker.api.rest.transaction.dto;

import com.expensetracker.common.util.QuickEntryParser;

import java.math.BigDecimal;

/**
 * Response DTO carrying the fields parsed from a quick-entry phrase, for the mobile app to
 * pre-fill the add-entry screen with. Parsing only -- nothing is saved by this endpoint.
 */
public record QuickEntryResponse(BigDecimal amount, String category, String payment, String date, String note, String type) {

    public static QuickEntryResponse from(QuickEntryParser.Parsed parsed) {
        return new QuickEntryResponse(
                parsed.amount(),
                parsed.category(),
                parsed.payment(),
                parsed.date().toString(),
                parsed.note(),
                parsed.type()
        );
    }
}
