package com.expensetracker.core.service.ai;

import java.time.LocalDate;

/** An inclusive date range in Asia/Kolkata days. {@code allTime} periods have wide bounds. */
public record AiPeriod(String label, LocalDate from, LocalDate to, boolean allTime) {

    static final LocalDate ALL_FROM = LocalDate.of(1970, 1, 1);
    static final LocalDate ALL_TO = LocalDate.of(2999, 12, 31);

    public static AiPeriod everything() {
        return new AiPeriod("all time", ALL_FROM, ALL_TO, true);
    }

    public static AiPeriod of(String label, LocalDate from, LocalDate to) {
        return new AiPeriod(label, from, to, false);
    }
}
