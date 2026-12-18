package com.expensetracker.api.rest.collection.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;

/** One Daily collection payment as sent by a phone. Amounts are whole paise. */
public record CollectionItem(
        @NotNull UUID clientId,
        @NotBlank @Size(max = 200) String fingerprint,
        @NotBlank @Pattern(regexp = "PAYTM|CASH|MANUAL") String source,
        @Min(1) @Max(100_000_000_00L) long amountPaise,
        @Size(max = 200) String payerName,
        @NotBlank @Size(max = 40) String eventType,
        @NotNull Instant occurredAt,
        @NotNull Instant updatedAt,
        boolean deleted
) {}
