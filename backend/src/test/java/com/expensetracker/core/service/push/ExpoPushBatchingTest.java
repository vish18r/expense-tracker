package com.expensetracker.core.service.push;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

class ExpoPushBatchingTest {

    @Test
    void splitsIntoBatchesOfAtMostOneHundred() {
        List<Integer> messages = IntStream.range(0, 250).boxed().toList();

        List<List<Integer>> batches = ExpoPushService.batches(messages);

        assertEquals(List.of(100, 100, 50), batches.stream().map(List::size).toList());
        assertEquals(messages, batches.stream().flatMap(List::stream).toList());
    }

    @Test
    void exactMultipleAndEmptyInput() {
        assertEquals(List.of(100), ExpoPushService.batches(IntStream.range(0, 100).boxed().toList())
                .stream().map(List::size).toList());
        assertEquals(List.of(), ExpoPushService.batches(List.of()));
    }
}
