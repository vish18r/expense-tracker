package com.expensetracker.core.service.user;

/**
 * Outcome of updating a user's reminder settings.
 */
public record UpdateReminderResult(boolean success, boolean emailNotVerified) {

    public static UpdateReminderResult ok() {
        return new UpdateReminderResult(true, false);
    }

    public static UpdateReminderResult rejectedEmailNotVerified() {
        return new UpdateReminderResult(false, true);
    }
}
