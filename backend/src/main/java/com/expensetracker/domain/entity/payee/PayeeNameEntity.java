package com.expensetracker.domain.entity.payee;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * A user's display name for a raw payee string (e.g. an SMS sender). {@code rawKey} is
 * lower(trim(raw)) and is what uniqueness is enforced on; {@code raw} keeps the original text.
 * Schema is managed by Flyway V6.
 */
@Entity
@Table(name = "payee_names", uniqueConstraints = {
        @UniqueConstraint(name = "uk_payee_names_user_raw_key", columnNames = {"userId", "rawKey"})
})
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PayeeNameEntity {

    @Id
    @Builder.Default
    private UUID id = UUID.randomUUID();

    @Column(nullable = false)
    private UUID userId;

    @Column(nullable = false, length = 200)
    private String rawKey;

    @Column(nullable = false, length = 200)
    private String raw;

    @Column(nullable = false, length = 100)
    private String displayName;

    @Builder.Default
    @Column(nullable = false)
    private Instant updatedAt = Instant.now();
}
