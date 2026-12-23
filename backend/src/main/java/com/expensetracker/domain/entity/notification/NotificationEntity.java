package com.expensetracker.domain.entity.notification;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * An in-app notification. (userId, dedupKey) is unique so a rule can never create two
 * notifications for the same event, even under concurrent saves. Schema is managed by Flyway V5.
 */
@Entity
@Table(name = "notifications", indexes = {
        @Index(name = "idx_notifications_user_created", columnList = "userId,createdAt")
}, uniqueConstraints = {
        @UniqueConstraint(name = "uk_notifications_user_dedup", columnNames = {"userId", "dedupKey"})
})
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class NotificationEntity {

    public enum Type { ALERT, AI_INSIGHT, PAYMENT, BILL }

    @Id
    @Builder.Default
    private UUID id = UUID.randomUUID();

    @Column(nullable = false)
    private UUID userId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Type type;

    @Column(nullable = false)
    private String title;

    @Column(nullable = false, length = 1000)
    private String body;

    private String actionType;

    @Column(nullable = false)
    private String dedupKey;

    @Builder.Default
    @Column(nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    private Instant readAt;
    private Instant dismissedAt;
}
