package com.expensetracker.api.rest.captured.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;

/** One captured payment. Parsed fields only; no raw notification text. */
public record CapturedPaymentItem(
        @NotNull UUID clientId,
        @NotNull @Size(max = 200) String fingerprint,
        @NotNull @Size(max = 20) String type,
        long amountPaise,
        @Size(max = 200) String merchant,
        @NotNull Instant occurredAt,
        boolean imported,
        @NotNull Instant updatedAt,
        boolean deleted) {
}
