package com.expensetracker.api.rest.sync.dto;

/**
 * Response DTO reporting how many pushed records were applied, skipped due to a newer
 * server-side change winning the conflict, or skipped because they were a repeat import of an
 * SMS the server already has a transaction for.
 */
public record SyncPushResponse(int applied, int skippedDueToConflict, int skippedDuplicateSms) {
}
