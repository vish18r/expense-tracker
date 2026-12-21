package com.expensetracker.domain.entity.collection;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name="closing_cash",uniqueConstraints=@UniqueConstraint(columnNames={"shop_id","day_key"}))
public class ClosingCashEntity {
    @Id private UUID id;
    @Column(name="shop_id") private UUID shopId;
    @Column(name="day_key") private LocalDate dayKey;
    private long amountPaise;
}
