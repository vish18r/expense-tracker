package com.expensetracker.domain.entity.collection;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;

@Entity
@Getter @Setter
@Table(name="daily_income",uniqueConstraints={
    @UniqueConstraint(columnNames={"userId","clientId"}),
    @UniqueConstraint(columnNames={"shopId","clientId"})
})
public class DailyIncomeEntity extends IncomeBase {
    @Column(nullable=false,length=64) private String sourceId;
    @Column(nullable=false) private long amountPaise;
    @Column(nullable=false,columnDefinition="boolean default false") private boolean expense;
    @Column(length=500) private String note;
    @Column(length=200) private String customerName;
    @Column(nullable=false) private Instant occurredAt;
    @Column(nullable=false) private UUID addedBy;
    @Column(nullable=false) private Instant createdAt;
    private Instant editedAt;
    @Column(length=200) private String voidReason;
}
