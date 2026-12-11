package com.expensetracker.api.rest.notification.dto;

import java.time.Instant;
import java.util.UUID;

public record NotificationResponse(
        UUID id,
        String type,
        String title,
        String body,
        String actionType,
        Instant createdAt,
        Instant readAt,
        boolean read
) {
}
