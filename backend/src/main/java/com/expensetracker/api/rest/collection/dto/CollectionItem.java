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
        @Size(max = 200) String fingerprint,
        @NotBlank @Pattern(regexp = "PAYTM|CASH|MANUAL|PHONEPE|GPAY|BHARATPE|CARD|BANK_TRANSFER|CREDIT_RECEIVED|OTHER|[a-f0-9-]{36}") String source,
        @Min(1) @Max(100_000_000_00L) long amountPaise,
        @Size(max = 200) String payerName,
        @NotBlank @Size(max = 40) String eventType,
        @NotNull Instant occurredAt,
        @NotNull Instant updatedAt,
        boolean deleted, @Size(max = 500) String note, UUID addedBy
) {}
