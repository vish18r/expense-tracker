package com.expensetracker.domain.entity.auth;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

/**
 * @author
 * @version 1.0
 */
@Entity
@Table(name = "otp_codes", indexes = {
        @Index(name = "idx_otp_codes_email", columnList = "email"),
        @Index(name = "idx_otp_codes_email_created_at", columnList = "email,createdAt")
})
public class OtpCodeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false)
    private String email;

    @Column(nullable = false)
    private String codeHash;

    @Column(nullable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant expiresAt;

    @Column(nullable = false)
    private int attempts;

    @Column(nullable = false)
    private boolean used;

    protected OtpCodeEntity() {
    }

    public OtpCodeEntity(String email, String codeHash, Instant expiresAt) {
        this.email = email;
        this.codeHash = codeHash;
        this.createdAt = Instant.now();
        this.expiresAt = expiresAt;
        this.attempts = 0;
        this.used = false;
    }

    public UUID getId() {
        return id;
    }

    public String getEmail() {
        return email;
    }

    public String getCodeHash() {
        return codeHash;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getExpiresAt() {
        return expiresAt;
    }

    public int getAttempts() {
        return attempts;
    }

    /**
     * Increments the number of failed verification attempts for this code.
     */
    public void incrementAttempts() {
        this.attempts++;
    }

    public boolean isUsed() {
        return used;
    }

    /**
     * Marks this code as used, preventing further verification attempts against it.
     */
    public void markUsed() {
        this.used = true;
    }

    /**
     * Checks whether this code's expiry time has passed.
     *
     * @return true if the code has expired
     */
    public boolean isExpired() {
        return Instant.now().isAfter(expiresAt);
    }
}
