package com.expensetracker.core.service.push;

import java.time.Duration;
import java.util.function.LongSupplier;

/** Only best-effort push uses this circuit. Never suppress ledger writes or inbox persistence. */
final class PushCircuit {
    private final LongSupplier clock;
    private int failures;
    private long retryAfter;
    private boolean probing;

    PushCircuit(LongSupplier clock) { this.clock = clock; }

    synchronized boolean acquire() {
        if (failures < 5) return true;
        if (probing || clock.getAsLong() - retryAfter < 0) return false;
        probing = true;
        return true;
    }

    synchronized void complete(boolean unavailable) {
        probing = false;
        failures = unavailable ? failures + 1 : 0;
        if (failures >= 5) retryAfter = clock.getAsLong() + Duration.ofSeconds(30).toNanos();
    }
}
