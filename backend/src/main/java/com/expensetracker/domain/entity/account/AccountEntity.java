package com.expensetracker.domain.entity.account;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * A wallet/account (e.g. "Cash", "UPI", "HDFC Bank") a user tracks money in separately.
 * Its running balance is computed, not stored: openingBalance plus income/expense transactions
 * assigned to it, plus/minus transfers in/out of it (see {@link com.expensetracker.core.service.account.AccountService}).
 */
@Entity
@Table(name = "accounts", indexes = {
        @Index(name = "idx_accounts_user_id", columnList = "userId"),
        @Index(name = "idx_accounts_user_updated_at", columnList = "userId,updatedAt")
})
public class AccountEntity {

    @Id
    private UUID id;

    @Column(nullable = false)
    private UUID userId;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false, precision = 15, scale = 2)
    private BigDecimal openingBalance;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant updatedAt;

    @Column(nullable = false)
    private boolean deleted;

    protected AccountEntity() {
    }

    public AccountEntity(UUID userId, String name, BigDecimal openingBalance) {
        this(UUID.randomUUID(), userId, name, openingBalance);
    }

    /**
     * Creates an account with a caller-supplied id, used when applying a synced client record
     * so the same id is kept stable across devices instead of being re-assigned by the server.
     */
    public AccountEntity(UUID id, UUID userId, String name, BigDecimal openingBalance) {
        this.id = id;
        this.userId = userId;
        this.name = name;
        this.openingBalance = openingBalance;
        this.createdAt = Instant.now();
        this.updatedAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public UUID getUserId() {
        return userId;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
        touch();
    }

    public BigDecimal getOpeningBalance() {
        return openingBalance;
    }

    public void setOpeningBalance(BigDecimal openingBalance) {
        this.openingBalance = openingBalance;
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

    public void markDeleted() {
        this.deleted = true;
        touch();
    }

    private void touch() {
        this.updatedAt = Instant.now();
    }
}
