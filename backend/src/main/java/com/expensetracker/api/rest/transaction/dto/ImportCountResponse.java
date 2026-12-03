package com.expensetracker.api.rest.transaction.dto;

/**
 * Response DTO for an SMS-import create call, reporting whether the transaction was saved or
 * skipped as a repeat import of an SMS already on file.
 */
public record ImportCountResponse(int imported, int skipped) {
}
