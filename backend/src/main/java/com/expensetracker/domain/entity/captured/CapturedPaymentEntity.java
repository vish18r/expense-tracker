package com.expensetracker.domain.entity.captured;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * A captured Paytm payment: parsed fields and a fingerprint only. Raw notification text is never stored.
 * Identity: (userId, fingerprint). Schema is managed by Flyway V12.
 */
@Entity
@Table(name = "captured_payments")
public class CapturedPaymentEntity {

    @Id
    private UUID id;

    @Column(nullable = false)
    private UUID userId;

    @Column(nullable = false)
    private UUID clientId;

    @Column(nullable = false, length = 200)
    private String fingerprint;

    @Column(nullable = false, length = 20)
    private String type;

    @Column(nullable = false)
    private long amountPaise;

    @Column(nullable = false, length = 200)
    private String merchant;

    @Column(nullable = false)
    private Instant occurredAt;

    @Column(nullable = false)
    private boolean imported;

    @Column(nullable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant updatedAt;

    private Instant deletedAt;

    protected CapturedPaymentEntity() {
    }

    public CapturedPaymentEntity(UUID userId, UUID clientId, String fingerprint, String type, long amountPaise,
                                 String merchant, Instant occurredAt, boolean imported, Instant updatedAt) {
        this.id = UUID.randomUUID();
        this.userId = userId;
        this.createdAt = Instant.now();
        apply(clientId, fingerprint, type, amountPaise, merchant, occurredAt, imported, updatedAt, null);
    }

    public void apply(UUID clientId, String fingerprint, String type, long amountPaise, String merchant,
                      Instant occurredAt, boolean imported, Instant updatedAt, Instant deletedAt) {
        this.clientId = clientId;
        this.fingerprint = fingerprint;
        this.type = type;
        this.amountPaise = amountPaise;
        this.merchant = merchant;
        this.occurredAt = occurredAt;
        this.imported = imported;
        this.updatedAt = updatedAt;
        this.deletedAt = deletedAt;
    }

    public UUID getId() { return id; }
    public UUID getUserId() { return userId; }
    public UUID getClientId() { return clientId; }
    public String getFingerprint() { return fingerprint; }
    public String getType() { return type; }
    public long getAmountPaise() { return amountPaise; }
    public String getMerchant() { return merchant; }
    public Instant getOccurredAt() { return occurredAt; }
    public boolean isImported() { return imported; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Instant getDeletedAt() { return deletedAt; }
}
