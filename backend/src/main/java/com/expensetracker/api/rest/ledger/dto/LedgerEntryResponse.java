package com.expensetracker.api.rest.ledger.dto;

import com.expensetracker.domain.entity.ledger.LedgerEntryEntity;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record LedgerEntryResponse(
        UUID id, long entryNumber, Instant occurredAt, String payerName, BigDecimal amount, String direction,
        String eventType, String source, UUID enteredBy, String enteredByName, String note, UUID reversesEntryId,
        String reversalReason, boolean reversed, Instant createdAt
) {
    public static LedgerEntryResponse from(LedgerEntryEntity e, boolean reversed, String enteredByName) {
        return new LedgerEntryResponse(e.getId(), e.getEntryNumber(), e.getOccurredAt(), e.getPayerName(), e.getAmount(),
                e.getDirection().name(), e.getEventType().name(), e.getSource().name(), e.getEnteredBy(), enteredByName,
                e.getNote(), e.getReversesEntryId(), e.getReversalReason(), reversed, e.getCreatedAt());
    }
}
