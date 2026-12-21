package com.expensetracker.domain.entity.collection;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.Instant;
import java.util.UUID;

/**
 * One payment in the shop's daily collection (a Paytm for Business payment or a cash sale).
 * Manual identity: (userId, clientId). Soft delete via deletedAt, so deletes sync to other devices.
 * Schema is managed by Flyway V11 and V14.
 */
@Entity
@Table(name = "daily_collection",
        uniqueConstraints = @UniqueConstraint(name = "uk_daily_collection_user_fingerprint", columnNames = {"userId", "fingerprint"}),
        indexes = {
                @Index(name = "idx_daily_collection_user_occurred", columnList = "userId, occurredAt"),
                @Index(name = "idx_daily_collection_user_updated", columnList = "userId, updatedAt, id")
        })
public class DailyCollectionEntity {

    @Id
    private UUID id;

    @Column(nullable = false)
    private UUID userId;

    @Column(nullable = false)
    private UUID clientId;

    @Column(nullable = false, length = 200)
    private String fingerprint;

    @Column(nullable = false, length = 64)
    private String source;

    @Column(nullable = false)
    private long amountPaise;

    @Column(nullable = false, length = 200)
    private String payerName;

    @Column(nullable = false, length = 40)
    private String eventType;

    @Column(nullable = false)
    private Instant occurredAt;

    @Column(nullable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant updatedAt;

    private Instant deletedAt;
    private Instant editedAt;
    private Instant voidedAt;
    private UUID voidedBy;
    @Column(length=200)
    private String voidReason;

    public void edited(Instant at) { editedAt = at; }

    public void setVoid(UUID actor, String reason, Instant at, boolean restore) {
        updatedAt = at;
        deletedAt = restore ? null : at;
        voidedAt = deletedAt;
        voidedBy = restore ? null : actor;
        voidReason = restore ? null : reason;
    }
    private UUID addedBy;
    private UUID ledgerId;

    public UUID getLedgerId() { return ledgerId; }
    public void linkLedger(UUID id) { ledgerId = id; }
    @Column(length = 500)
    private String note;

    public UUID getAddedBy() { return addedBy == null ? userId : addedBy; }
    public String getNote() { return note; }
    public void annotate(UUID actor, String note) {
        if (addedBy == null) addedBy = actor;
        this.note = note;
    }

    public void reverse(Instant when) {
        deletedAt = when;
        updatedAt = when;
    }

    public DailyCollectionEntity() {
    }

    public DailyCollectionEntity(UUID userId, UUID clientId, String fingerprint, String source, long amountPaise,
                                 String payerName, String eventType, Instant occurredAt, Instant updatedAt) {
        this.id = UUID.randomUUID();
        this.userId = userId;
        this.clientId = clientId;
        this.fingerprint = fingerprint;
        this.source = source;
        this.amountPaise = amountPaise;
        this.payerName = payerName;
        this.eventType = eventType;
        this.occurredAt = occurredAt;
        this.createdAt = Instant.now();
        this.updatedAt = updatedAt;
    }

    public UUID getId() { return id; }
    public UUID getUserId() { return userId; }
    public UUID getClientId() { return clientId; }
    public String getFingerprint() { return fingerprint; }
    public String getSource() { return source; }
    public long getAmountPaise() { return amountPaise; }
    public String getPayerName() { return payerName; }
    public String getEventType() { return eventType; }
    public Instant getOccurredAt() { return occurredAt; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Instant getDeletedAt() { return deletedAt; }

    /** Applies a newer version of the same payment from a device. */
    public void apply(UUID newClientId, String newSource, long newAmountPaise, String newPayerName,
                      String newEventType, Instant newOccurredAt, Instant newUpdatedAt, Instant newDeletedAt) {
        this.clientId = newClientId;
        this.source = newSource;
        this.amountPaise = newAmountPaise;
        this.payerName = newPayerName;
        this.eventType = newEventType;
        this.occurredAt = newOccurredAt;
        this.updatedAt = newUpdatedAt;
        this.deletedAt = newDeletedAt;
    }
}
