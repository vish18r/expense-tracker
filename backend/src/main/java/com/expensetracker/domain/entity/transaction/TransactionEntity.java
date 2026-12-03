package com.expensetracker.domain.entity.transaction;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Lob;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * @author
 * @version 1.0
 */
@Entity
@Table(name = "transactions", indexes = {
        @Index(name = "idx_transactions_user_id", columnList = "userId"),
        @Index(name = "idx_transactions_user_date", columnList = "userId,transactionDate"),
        @Index(name = "idx_transactions_user_updated_at", columnList = "userId,updatedAt")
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

    /** Optional: which of the user's accounts/wallets this entry is assigned to. */
    private UUID accountId;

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

    public UUID getAccountId() {
        return accountId;
    }

    public void setAccountId(UUID accountId) {
        this.accountId = accountId;
        touch();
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
