package com.expensetracker.api.rest.user.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

/**
 * Request DTO for sending an ownership-verification code to a candidate reminder-email address.
 */
public record RequestReminderEmailRequest(@NotBlank @Email String email) {
}
