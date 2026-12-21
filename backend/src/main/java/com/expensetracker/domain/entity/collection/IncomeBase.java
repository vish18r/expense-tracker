package com.expensetracker.domain.entity.collection;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;

@MappedSuperclass
@Getter @Setter
public abstract class IncomeBase {
    @Id private UUID id = UUID.randomUUID();
    @Column(nullable=false) private UUID userId;
    @Column(nullable=false) private UUID shopId;
    @Column(nullable=false) private UUID clientId;
    @Column(nullable=false) private Instant updatedAt;
    private Instant deletedAt;
}
