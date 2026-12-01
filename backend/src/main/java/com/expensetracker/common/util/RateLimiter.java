package com.expensetracker.common.util;

import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * In-memory sliding-window rate limiter keyed by an arbitrary string (e.g. an email).
 * Not distributed; sufficient for a single-instance deployment.
 */
@Component
public class RateLimiter {

    private final Map<String, Deque<Instant>> hits = new ConcurrentHashMap<>();

    /**
     * Records an attempt for the given key and reports whether it exceeds the allowed rate.
     *
     * @param key        the identity being rate-limited (e.g. an email address)
     * @param maxHits    the maximum number of attempts allowed within the window
     * @param window     the sliding time window
     * @return true if this attempt should be allowed, false if the limit has been exceeded
     */
    public boolean allow(String key, int maxHits, Duration window) {
        Instant now = Instant.now();
        Instant windowStart = now.minus(window);

        Deque<Instant> timestamps = hits.computeIfAbsent(key, k -> new ArrayDeque<>());

        synchronized (timestamps) {
            while (!timestamps.isEmpty() && timestamps.peekFirst().isBefore(windowStart)) {
                timestamps.pollFirst();
            }

            if (timestamps.size() >= maxHits) {
                return false;
            }

            timestamps.addLast(now);
            return true;
        }
    }
}
