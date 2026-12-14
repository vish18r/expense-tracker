package com.expensetracker.core.service.ai;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class AiConversationContextTest {

    /** A clock the test can move forward. */
    private static final class MutableClock extends Clock {
        private Instant now = Instant.parse("2026-12-11T10:00:00Z");

        void advance(Duration d) {
            now = now.plus(d);
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }

    private static AiConversationContext.State state(String category) {
        return new AiConversationContext.State(AiIntent.CATEGORY_SPENT,
                AiPeriod.of("last month", LocalDate.of(2026, 11, 1), LocalDate.of(2026, 11, 30)), category);
    }

    @Test
    void remembersForTheSameUserOnly() {
        AiConversationContext ctx = new AiConversationContext(new MutableClock());
        UUID a = UUID.randomUUID();
        UUID b = UUID.randomUUID();
        ctx.remember(a, state("Food"));
        assertEquals("Food", ctx.get(a).orElseThrow().lastCategory());
        assertTrue(ctx.get(b).isEmpty(), "another user must not see it");
    }

    @Test
    void forgetsAfterThirtyMinutesWithoutAMessage() {
        MutableClock clock = new MutableClock();
        AiConversationContext ctx = new AiConversationContext(clock);
        UUID user = UUID.randomUUID();
        ctx.remember(user, state("Food"));

        clock.advance(Duration.ofMinutes(29).plusSeconds(59));
        assertTrue(ctx.get(user).isPresent(), "still remembered just before 30 minutes");

        clock.advance(Duration.ofSeconds(1));
        assertTrue(ctx.get(user).isEmpty(), "forgotten at 30 minutes");
    }

    @Test
    void aNewMessageRestartsTheThirtyMinutes() {
        MutableClock clock = new MutableClock();
        AiConversationContext ctx = new AiConversationContext(clock);
        UUID user = UUID.randomUUID();
        ctx.remember(user, state("Food"));
        clock.advance(Duration.ofMinutes(20));
        ctx.remember(user, state("Travel"));
        clock.advance(Duration.ofMinutes(20));
        assertEquals("Travel", ctx.get(user).orElseThrow().lastCategory());
    }

    @Test
    void expiredEntriesAreEvictedWhenAnotherUserWrites() {
        MutableClock clock = new MutableClock();
        AiConversationContext ctx = new AiConversationContext(clock);
        ctx.remember(UUID.randomUUID(), state("Food"));
        ctx.remember(UUID.randomUUID(), state("Food"));
        assertEquals(2, ctx.size());
        clock.advance(Duration.ofMinutes(31));
        ctx.remember(UUID.randomUUID(), state("Bills"));
        assertEquals(1, ctx.size(), "the two expired entries are gone");
    }

    // ---- scorer bands -----------------------------------------------------------------------------------------

    private static Map<AiIntent, Double> score(String text) {
        return AiIntentScorer.score(AiTextUtil.tokens(AiTextUtil.normalize(text)));
    }

    @Test
    void clearQuestionsScoreAtLeastPointSix() {
        assertTrue(score("how much did i spend this month").get(AiIntent.TOTAL_SPENT) >= 0.6);
        assertTrue(score("how much is left this month").get(AiIntent.REMAINING_BALANCE) >= 0.6);
        assertTrue(score("what is my income").get(AiIntent.TOTAL_INCOME) >= 0.6);
    }

    @Test
    void remainingBalanceWordsDoNotScoreAsSpending() {
        Map<AiIntent, Double> s = score("how much is left this month");
        assertTrue(s.get(AiIntent.TOTAL_SPENT) < 0.3, "spending score for a 'left' question: " + s.get(AiIntent.TOTAL_SPENT));
        assertTrue(score("remaining balance").get(AiIntent.TOTAL_SPENT) < 0.3);
    }

    @Test
    void vaguePhrasesLandInTheClarifyBand() {
        Map<AiIntent, Double> s = score("my paper total still avai");
        assertTrue(s.get(AiIntent.REMAINING_BALANCE) >= 0.3 && s.get(AiIntent.REMAINING_BALANCE) < 0.6);
        assertTrue(s.get(AiIntent.TOTAL_SPENT) >= 0.3 && s.get(AiIntent.TOTAL_SPENT) < 0.6);
        for (AiIntent intent : List.of(AiIntent.TOTAL_SPENT, AiIntent.REMAINING_BALANCE)) {
            assertTrue(s.get(intent) < AiQuestionParser.ANSWER_THRESHOLD, "must not be answered: " + intent);
        }
    }

    @Test
    void nonsenseScoresBelowPointThree() {
        for (String q : List.of("xyz", "purple monkey dishwasher", "qwerty asdf")) {
            double best = score(q).entrySet().stream().mapToDouble(Map.Entry::getValue).max().orElse(0);
            assertTrue(best < 0.3, q + " scored " + best);
        }
        assertFalse(score("xyz").isEmpty());
    }
}
