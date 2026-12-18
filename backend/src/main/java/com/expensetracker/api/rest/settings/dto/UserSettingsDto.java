package com.expensetracker.api.rest.settings.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.Instant;

/** Reminder settings. updatedAt is sent on save so the newer copy wins; null on a GET for a new user. */
public record UserSettingsDto(
        boolean reminderEnabled,
        @Min(0) @Max(23) int reminderHour,
        @Min(0) @Max(59) int reminderMinute,
        @NotNull Instant updatedAt) {
}
