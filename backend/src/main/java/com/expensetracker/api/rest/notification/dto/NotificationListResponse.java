package com.expensetracker.api.rest.notification.dto;

import java.util.List;

/** A page of notifications (newest first) plus the user's total unread count for the bell dot. */
public record NotificationListResponse(
        List<NotificationResponse> items,
        long unreadCount,
        int page,
        int size,
        int totalPages,
        boolean hasNext
) {
}
