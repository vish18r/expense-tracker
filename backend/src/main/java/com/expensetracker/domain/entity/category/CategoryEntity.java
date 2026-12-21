package com.expensetracker.domain.entity.category;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import java.time.Instant;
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
 * on the {@code indexes} list below. idx_categories_user_id was dropped in V2 as redundant with
 * idx_categories_user_updated_at (same leading column).
 *
 * @author
 * @version 1.0
 */
@Entity
@Table(name = "categories", indexes = {
        @Index(name = "idx_categories_user_updated_at", columnList = "userId,updatedAt")
})
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@ToString
@EqualsAndHashCode
public class CategoryEntity {

    /** Defaults to a server-generated id; pass an id to the builder to keep a synced client id. */
    @Id
    @Builder.Default
    private UUID id = UUID.randomUUID();

    @Column(nullable = false)
    private UUID userId;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false)
    private String type;

    @Builder.Default
    @Column(nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    @Builder.Default
    @Column(nullable = false)
    private Instant updatedAt = Instant.now();

    @Column(nullable = false)
    private boolean deleted;

    /** Icon the user picked for this category; null means the default icon. */
    @Column(length = 40)
    private String icon;
    @Column(length=7)
    private String color;

    @jakarta.persistence.PrePersist
    public void defaults() {
        if (name == null) return;
        if (color==null) color=com.expensetracker.CategoryDefaults.color(name);
        if (icon==null) icon=com.expensetracker.CategoryDefaults.icon(name);
    }
}
