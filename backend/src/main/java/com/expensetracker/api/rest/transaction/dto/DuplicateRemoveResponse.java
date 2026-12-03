package com.expensetracker.api.rest.transaction.dto;

/**
 * Response DTO for POST /api/transactions/duplicates/remove.
 */
public record DuplicateRemoveResponse(int deleted, String backupFileName) {
}
