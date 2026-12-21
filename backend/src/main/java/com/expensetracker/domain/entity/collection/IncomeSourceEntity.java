package com.expensetracker.domain.entity.collection;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;

@Entity
@Getter @Setter
@Table(name="income_sources",uniqueConstraints={
    @UniqueConstraint(columnNames={"userId","clientId"}),
    @UniqueConstraint(columnNames={"shopId","clientId"})
})
public class IncomeSourceEntity extends IncomeBase {
    @Column(nullable=false,length=60) private String name;
    @Column(nullable=false,length=40) private String icon;
    @Column(nullable=false,length=7) private String color;
    @Column(nullable=false) private int sort;
}
