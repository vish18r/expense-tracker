package com.expensetracker.core.service.push;

import org.junit.jupiter.api.Test;
import java.util.concurrent.atomic.AtomicLong;
import static org.junit.jupiter.api.Assertions.*;

class PushCircuitTest {
    @Test void limitsOutagesAndAllowsOneRecoveryProbe() {
        var clock = new AtomicLong();
        var circuit = new PushCircuit(clock::get);
        for (int i=0;i<5;i++) {
            assertTrue(circuit.acquire());
            circuit.complete(true);
        }
        assertFalse(circuit.acquire());
        clock.set(30_000_000_000L);
        assertTrue(circuit.acquire());
        assertFalse(circuit.acquire());
        circuit.complete(false);
        assertTrue(circuit.acquire());
    }
}
