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
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.ToString;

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
        @Index(name = "idx_transactions_user_updated_at", columnList = "userId,updatedAt"),
        @Index(name = "idx_transactions_user_category", columnList = "userId,categoryId"),
        @Index(name = "idx_transactions_user_type_date", columnList = "userId,type,transactionDate")
}, uniqueConstraints = {
        // Rows with a null smsFingerprint (the vast majority -- manual entries) don't collide:
        // standard SQL unique constraints treat NULL as distinct from any other value, in both
        // Postgres and H2, so this only ever blocks a true repeat SMS import for the same user.
        @UniqueConstraint(name = "uk_transactions_user_sms_fingerprint", columnNames = {"userId", "smsFingerprint"})
})
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@ToString(exclude = "receiptData")
@EqualsAndHashCode
public class TransactionEntity {

    /** Defaults to a server-generated id; pass an id to the builder to keep a synced client id. */
    @Id
    @Builder.Default
    private UUID id = UUID.randomUUID();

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

    @Builder.Default
    @Column(nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    @Builder.Default
    @Column(nullable = false)
    private Instant updatedAt = Instant.now();

    @Column(nullable = false)
    private boolean deleted;

    @Lob
    @Column(columnDefinition = "TEXT")
    private String receiptData;

    private String receiptMimeType;

    /**
     * SHA-256 fingerprint of the source SMS (sender + body + received time), set only for
     * transactions imported from SMS. Null for manually-entered transactions. Set once at
     * creation and never changed afterwards.
     */
    private String smsFingerprint;

    /** When the source SMS was received on-device, for transactions imported from SMS. */
    private Instant smsReceivedAt;

    /** The source SMS's sender, for transactions imported from SMS. */
    private String smsSender;
}
