package com.expensetracker.domain.entity.account;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * A movement of money from one of the user's accounts to another (e.g. cash deposited into a
 * bank account). Distinct from {@link com.expensetracker.domain.entity.transaction.TransactionEntity},
 * since a transfer is neither income nor expense -- it doesn't change the user's total net worth.
 */
@Entity
@Table(name = "transfers", indexes = {
        @Index(name = "idx_transfers_user_id", columnList = "userId"),
        @Index(name = "idx_transfers_from_account", columnList = "fromAccountId"),
        @Index(name = "idx_transfers_to_account", columnList = "toAccountId")
})
public class TransferEntity {

    @Id
    private UUID id;

    @Column(nullable = false)
    private UUID userId;

    @Column(nullable = false)
    private UUID fromAccountId;

    @Column(nullable = false)
    private UUID toAccountId;

    @Column(nullable = false, precision = 15, scale = 2)
    private BigDecimal amount;

    @Column(nullable = false)
    private LocalDate transferDate;

    @Column(nullable = false)
    private String note;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private boolean deleted;

    protected TransferEntity() {
    }

    public TransferEntity(UUID userId, UUID fromAccountId, UUID toAccountId, BigDecimal amount,
                     LocalDate transferDate, String note) {
        this.id = UUID.randomUUID();
        this.userId = userId;
        this.fromAccountId = fromAccountId;
        this.toAccountId = toAccountId;
        this.amount = amount;
        this.transferDate = transferDate;
        this.note = note == null ? "" : note;
        this.createdAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public UUID getUserId() {
        return userId;
    }

    public UUID getFromAccountId() {
        return fromAccountId;
    }

    public UUID getToAccountId() {
        return toAccountId;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public LocalDate getTransferDate() {
        return transferDate;
    }

    public String getNote() {
        return note;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public boolean isDeleted() {
        return deleted;
    }

    public void markDeleted() {
        this.deleted = true;
    }
}
