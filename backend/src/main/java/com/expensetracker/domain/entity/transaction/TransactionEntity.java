package com.expensetracker.domain.entity.transaction;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Lob;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Indexes on this table are now managed by Flyway (src/main/resources/db/migration), not these
 * annotations -- ddl-auto is validate in every Postgres-backed profile, so Hibernate never acts
 * on the {@code indexes} list below. idx_transactions_user_id was dropped in V2 as redundant
 * with idx_transactions_user_date (same leading column).
 *
 * @author
 * @version 1.0
 */
@Entity
@Table(name = "transactions", indexes = {
        @Index(name = "idx_transactions_user_date", columnList = "userId,transactionDate"),
        @Index(name = "idx_transactions_user_updated_at", columnList = "userId,updatedAt")
}, uniqueConstraints = {
        // Rows with a null smsFingerprint (the vast majority -- manual entries) don't collide:
        // standard SQL unique constraints treat NULL as distinct from any other value, in both
        // Postgres and H2, so this only ever blocks a true repeat SMS import for the same user.
        @UniqueConstraint(name = "uk_transactions_user_sms_fingerprint", columnNames = {"userId", "smsFingerprint"})
})
public class TransactionEntity {

    @Id
    private UUID id;

    @Column(nullable = false)
    private UUID userId;

    @Column(nullable = false)
    private UUID categoryId;

    @Column(nullable = false)
    private String type;

    @Column(nullable = false, precision = 15, scale = 2)
    private BigDecimal amount;

    private String note;

    private String payment;

    @Column(nullable = false)
    private LocalDate transactionDate;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant updatedAt;

    @Column(nullable = false)
    private boolean deleted;

    @Lob
    @Column(columnDefinition = "TEXT")
    private String receiptData;

    private String receiptMimeType;

    /**
     * SHA-256 fingerprint of the source SMS (sender + body + received time), set only for
     * transactions imported from SMS. Null for manually-entered transactions. Never changed
     * after creation -- see {@link #assignSmsMetadata}.
     */
    private String smsFingerprint;

    /** When the source SMS was received on-device, for transactions imported from SMS. */
    private Instant smsReceivedAt;

    /** The source SMS's sender, for transactions imported from SMS. */
    private String smsSender;

    protected TransactionEntity() {
    }

    public TransactionEntity(UUID userId, UUID categoryId, String type, BigDecimal amount,
                        String note, String payment, LocalDate transactionDate) {
        this(UUID.randomUUID(), userId, categoryId, type, amount, note, payment, transactionDate);
    }

    /**
     * Creates a transaction with a caller-supplied id, used when applying a synced client record
     * so the same id is kept stable across devices instead of being re-assigned by the server.
     */
    public TransactionEntity(UUID id, UUID userId, UUID categoryId, String type, BigDecimal amount,
                        String note, String payment, LocalDate transactionDate) {
        this.id = id;
        this.userId = userId;
        this.categoryId = categoryId;
        this.type = type;
        this.amount = amount;
        this.note = note;
        this.payment = payment;
        this.transactionDate = transactionDate;
        this.createdAt = Instant.now();
        this.updatedAt = Instant.now();
        this.deleted = false;
    }

    public UUID getId() {
        return id;
    }

    public UUID getUserId() {
        return userId;
    }

    public UUID getCategoryId() {
        return categoryId;
    }

    public void setCategoryId(UUID categoryId) {
        this.categoryId = categoryId;
        touch();
    }

    public String getType() {
        return type;
    }

    public void setType(String type) {
        this.type = type;
        touch();
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public void setAmount(BigDecimal amount) {
        this.amount = amount;
        touch();
    }

    public String getNote() {
        return note;
    }

    public void setNote(String note) {
        this.note = note;
        touch();
    }

    public String getPayment() {
        return payment;
    }

    public void setPayment(String payment) {
        this.payment = payment;
        touch();
    }

    public LocalDate getTransactionDate() {
        return transactionDate;
    }

    public void setTransactionDate(LocalDate transactionDate) {
        this.transactionDate = transactionDate;
        touch();
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public boolean isDeleted() {
        return deleted;
    }

    public String getReceiptData() {
        return receiptData;
    }

    public String getReceiptMimeType() {
        return receiptMimeType;
    }

    /**
     * Stores the receipt's content (base64-encoded) and MIME type, so the attached bill/receipt
     * file itself is synced and kept server-side, not just its local-device file path.
     */
    public void setReceipt(String receiptData, String receiptMimeType) {
        this.receiptData = receiptData;
        this.receiptMimeType = receiptMimeType;
        touch();
    }

    public String getSmsFingerprint() {
        return smsFingerprint;
    }

    public Instant getSmsReceivedAt() {
        return smsReceivedAt;
    }

    public String getSmsSender() {
        return smsSender;
    }

    /**
     * Records the fingerprint of the SMS this transaction was imported from. Only ever called
     * once, right after construction and before the first save -- the fingerprint, received
     * time, and sender are immutable for the lifetime of the row.
     */
    public void assignSmsMetadata(String smsFingerprint, Instant smsReceivedAt, String smsSender) {
        this.smsFingerprint = smsFingerprint;
        this.smsReceivedAt = smsReceivedAt;
        this.smsSender = smsSender;
    }

    /**
     * Marks this transaction as soft-deleted.
     */
    public void markDeleted() {
        this.deleted = true;
        touch();
    }

    private void touch() {
        this.updatedAt = Instant.now();
    }
}
