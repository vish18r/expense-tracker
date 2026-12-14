package com.expensetracker.domain.entity.ledger;

/** CREDIT = money received, DEBIT = money paid out. Amounts are always positive; the direction carries the sign. */
public enum LedgerDirection {
    CREDIT,
    DEBIT;

    public LedgerDirection opposite() {
        return this == CREDIT ? DEBIT : CREDIT;
    }
}
