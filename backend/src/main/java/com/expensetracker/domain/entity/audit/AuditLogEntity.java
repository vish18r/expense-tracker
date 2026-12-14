package com.expensetracker.domain.entity.audit;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.Immutable;

/** A record of an admin action or login failure. Never holds passwords or tokens. Schema: Flyway V9. */
@Entity
@Immutable
@Table(name = "audit_log", indexes = {
        @Index(name = "idx_audit_log_occurred_at", columnList = "occurredAt")
})
@Getter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AuditLogEntity {

    @Id
    @Builder.Default
    private UUID id = UUID.randomUUID();

    @Builder.Default
    @Column(nullable = false, updatable = false)
    private Instant occurredAt = Instant.now();

    @Column(updatable = false)
    private UUID actorId;

    @Column(nullable = false, length = 100, updatable = false)
    private String action;

    @Column(updatable = false)
    private UUID targetId;

    @Column(length = 500, updatable = false)
    private String detail;

    @Column(length = 64, updatable = false)
    private String ipAddress;
}
