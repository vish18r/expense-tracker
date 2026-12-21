package com.expensetracker.domain.entity.collection;

import jakarta.persistence.*;
import java.io.Serializable;
import java.time.Instant;
import java.util.UUID;
import lombok.Data;

/** Mirror the Flyway schema in Hibernate-managed development databases. */
@Entity
@Table(name="collection_sources")
@IdClass(CollectionSourceEntity.Key.class)
public class CollectionSourceEntity {
    @Data
    public static class Key implements Serializable {
        private UUID userId;
        private UUID clientId;
    }
    @Id private UUID userId;
    @Id private UUID clientId;
    @Column(nullable=false, length=60) private String name;
    @Column(nullable=false, length=40) private String icon;
    @Column(nullable=false, length=7) private String color;
    @Column(nullable=false) private Instant updatedAt;
    private Instant deletedAt;
}
