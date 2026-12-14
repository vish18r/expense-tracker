package com.expensetracker.domain.entity.ledger;

import java.util.EnumSet;
import java.util.Set;

public enum LedgerEventType {
    UPI_SALE,
    CASH_SALE,
    SETTLEMENT,
    REFUND,
    EXPENSE,
    OTHER,
    /** Created only by the reverse endpoint; cancels an earlier entry. */
    REVERSAL;

    /** Event types that count towards the "sales" total. SETTLEMENT is shown in the ledger but never counted as a sale. */
    public static final Set<LedgerEventType> SALE_TYPES = EnumSet.of(UPI_SALE, CASH_SALE);

    public boolean isSale() {
        return SALE_TYPES.contains(this);
    }
}
