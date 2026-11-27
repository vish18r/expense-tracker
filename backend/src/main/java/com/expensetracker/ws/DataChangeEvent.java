package com.expensetracker.ws;

import java.time.Instant;
import java.util.UUID;

/**
 * Event broadcast to a user's connected devices when one of their records changes.
 */
public record DataChangeEvent(String entityType, String action, UUID id, Instant occurredAt) {
}
