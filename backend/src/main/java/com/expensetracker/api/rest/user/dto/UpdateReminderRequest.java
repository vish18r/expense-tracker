package com.expensetracker.api.rest.user.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/**
 * Request DTO for updating the authenticated user's reminder settings.
 */
public record UpdateReminderRequest(
        @NotNull Boolean emailReminder,
        @NotNull @Pattern(regexp = "([01]\\d|2[0-3]):[0-5]\\d", message = "reminderTime must be in HH:mm format")
        String reminderTime
) {
}
