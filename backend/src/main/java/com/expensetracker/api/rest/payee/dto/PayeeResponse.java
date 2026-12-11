package com.expensetracker.api.rest.payee.dto;

import java.time.Instant;

public record PayeeResponse(String raw, String displayName, Instant updatedAt) {
}
