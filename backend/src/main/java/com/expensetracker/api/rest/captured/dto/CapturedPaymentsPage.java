package com.expensetracker.api.rest.captured.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

/** Push body, and the pull response (nextCursor is null on the last page). */
public record CapturedPaymentsPage(
        @NotNull @Size(max = 500) @Valid List<CapturedPaymentItem> items,
        String nextCursor,
        Instant serverTime) {
}
