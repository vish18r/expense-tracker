package com.expensetracker.domain.entity.category;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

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
public class CategoryEntity {

    @Id
    private UUID id;

    @Column(nullable = false)
    private UUID userId;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false)
    private String type;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant updatedAt;

    @Column(nullable = false)
    private boolean deleted;

    protected CategoryEntity() {
    }

    public CategoryEntity(UUID userId, String name, String type) {
        this(UUID.randomUUID(), userId, name, type);
    }

    /**
     * Creates a category with a caller-supplied id, used when applying a synced client record
     * so the same id is kept stable across devices instead of being re-assigned by the server.
     */
    public CategoryEntity(UUID id, UUID userId, String name, String type) {
        this.id = id;
        this.userId = userId;
        this.name = name;
        this.type = type;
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

    public String getType() {
        return type;
    }

    public void setType(String type) {
        this.type = type;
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

    /**
     * Marks this category as soft-deleted.
     */
    public void markDeleted() {
        this.deleted = true;
        touch();
    }

    private void touch() {
        this.updatedAt = Instant.now();
    }
}
