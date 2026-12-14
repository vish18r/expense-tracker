package com.expensetracker.domain.entity.ledger;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.ToString;
import org.hibernate.annotations.Immutable;

/**
 * One line of the collection ledger. Append-only: the entity is {@link Immutable}, the repository has no
 * update/delete methods, and on PostgreSQL triggers (Flyway V10) reject UPDATE/DELETE/TRUNCATE. A mistake is
 * corrected by adding a REVERSAL entry (opposite direction, pointing at the original) plus a new correct entry.
 * Schema is managed by Flyway V9.
 */
@Entity
@Immutable
@Table(name = "ledger_entries", indexes = {
        @Index(name = "idx_ledger_occurred_at", columnList = "occurredAt"),
        @Index(name = "idx_ledger_entered_by_occurred", columnList = "enteredBy,occurredAt")
}, uniqueConstraints = {
        @UniqueConstraint(name = "uk_ledger_entry_number", columnNames = "entryNumber"),
        @UniqueConstraint(name = "uk_ledger_idempotency_key", columnNames = "idempotencyKey"),
        @UniqueConstraint(name = "uk_ledger_reverses_entry", columnNames = "reversesEntryId")
})
@Getter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@ToString(exclude = {"payerName", "note"})
public class LedgerEntryEntity {

    @Id
    @Builder.Default
    private UUID id = UUID.randomUUID();

    @Column(nullable = false, updatable = false)
    private long entryNumber;

    @Column(nullable = false, updatable = false)
    private Instant occurredAt;

    @Column(length = 200, updatable = false)
    private String payerName;

    @Column(nullable = false, precision = 15, scale = 2, updatable = false)
    private BigDecimal amount;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false)
    private LedgerDirection direction;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false)
    private LedgerEventType eventType;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false)
    private LedgerSource source;

    /** Null once the entering user's account has been deleted (the entry is anonymised, never removed). */
    @Column(updatable = false)
    private UUID enteredBy;

    @Column(length = 500, updatable = false)
    private String note;

    @Column(nullable = false, length = 100, updatable = false)
    private String idempotencyKey;

    /** For a REVERSAL entry: the entry it cancels. Unique, so an entry can be reversed at most once. */
    @Column(updatable = false)
    private UUID reversesEntryId;

    /** For a REVERSAL entry: the event type of the cancelled entry (lets the "sales" total subtract it in SQL). */
    @Enumerated(EnumType.STRING)
    @Column(updatable = false)
    private LedgerEventType reversedEventType;

    @Column(length = 500, updatable = false)
    private String reversalReason;

    @Builder.Default
    @Column(nullable = false, updatable = false)
    private Instant createdAt = Instant.now();
}
