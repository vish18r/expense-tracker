package com.expensetracker.domain.entity.ledger;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Single-row counter that hands out gapless ledger entry numbers. The row is locked (SELECT ... FOR UPDATE)
 * in the same transaction that inserts the entry, so a rolled-back entry never burns a number.
 */
@Entity
@Table(name = "ledger_counter")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class LedgerCounterEntity {

    public static final int SINGLETON_ID = 1;

    @Id
    private int id;

    @Column(nullable = false)
    private long lastNumber;
}
