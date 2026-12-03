package com.expensetracker.api.rest.transaction.dto;

import java.util.List;

/**
 * Response DTO for GET /api/transactions/duplicates.
 */
public record DuplicatesResponse(List<DuplicateGroupResponse> groups) {
}
