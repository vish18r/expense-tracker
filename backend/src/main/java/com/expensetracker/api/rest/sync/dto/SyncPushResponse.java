package com.expensetracker.api.rest.sync.dto;

/**
 * Response DTO reporting how many pushed records were applied versus skipped due to a newer
 * server-side change winning the conflict.
 */
public record SyncPushResponse(int applied, int skippedDueToConflict) {
}
