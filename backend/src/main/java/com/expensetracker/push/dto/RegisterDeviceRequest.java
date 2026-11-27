package com.expensetracker.push.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * Request DTO for registering a device's FCM token for push notifications.
 */
public record RegisterDeviceRequest(@NotBlank String token) {
}
