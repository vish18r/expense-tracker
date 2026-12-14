package com.expensetracker.core.service.ai;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Remembers, per user, the last intent, period and category so a follow-up like "what about last month?"
 * works. Held in memory per user (never global state shared across users) and forgotten after 30 minutes
 * without a message.
 */
@Component
public class AiConversationContext {

    static final Duration TTL = Duration.ofMinutes(30);

    public record State(AiIntent lastIntent, AiPeriod lastPeriod, String lastCategory) {
    }

    private record Entry(State state, Instant touched) {
    }

    private final Map<UUID, Entry> entries = new ConcurrentHashMap<>();
    private final Clock clock;

    @Autowired
    public AiConversationContext() {
        this(Clock.systemUTC());
    }

    AiConversationContext(Clock clock) {
        this.clock = clock;
    }

    public Optional<State> get(UUID userId) {
        Entry entry = entries.get(userId);
        if (entry == null) {
            return Optional.empty();
        }
        if (isExpired(entry)) {
            entries.remove(userId, entry);
            return Optional.empty();
        }
        return Optional.of(entry.state());
    }

    public void remember(UUID userId, State state) {
        evictExpired();
        entries.put(userId, new Entry(state, clock.instant()));
    }

    int size() {
        return entries.size();
    }

    private void evictExpired() {
        entries.entrySet().removeIf(e -> isExpired(e.getValue()));
    }

    private boolean isExpired(Entry entry) {
        return Duration.between(entry.touched(), clock.instant()).compareTo(TTL) >= 0;
    }
}
