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
        boolean read, Target target
) {
    public enum Kind { CHAT, PERSONAL, LEDGER, TRANSACTION, BUDGET, ADD, INBOX }
    public record Target(Kind type, String id, String conversationId) {}
}
