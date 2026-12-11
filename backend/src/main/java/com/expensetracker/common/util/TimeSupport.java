package com.expensetracker.common.util;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;

/**
 * Single source of truth for the app's business time zone: every "today", "this week" and day
 * boundary is computed in Asia/Kolkata, regardless of the server's own zone.
 */
public final class TimeSupport {

    public static final ZoneId IST = ZoneId.of("Asia/Kolkata");

    private TimeSupport() {
    }

    public static LocalDate today() {
        return LocalDate.now(IST);
    }

    public static ZonedDateTime inIst(Instant instant) {
        return instant.atZone(IST);
    }
}
