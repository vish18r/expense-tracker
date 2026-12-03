package com.expensetracker.api.rest.user.dto;

import com.expensetracker.domain.entity.user.User;

/**
 * Response DTO for the authenticated user's reminder settings.
 */
public record ReminderSettingsResponse(
        boolean emailReminder,
        String reminderTime,
        String reminderEmail,
        boolean reminderEmailVerified
) {

    public static ReminderSettingsResponse from(User user) {
        return new ReminderSettingsResponse(
                user.isEmailReminder(),
                user.getReminderTime(),
                user.getReminderEmail(),
                user.isReminderEmailVerified()
        );
    }
}
