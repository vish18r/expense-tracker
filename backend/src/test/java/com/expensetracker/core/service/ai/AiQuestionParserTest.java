package com.expensetracker.core.service.ai;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.expensetracker.api.rest.ai.dto.ReplyType;
import com.expensetracker.core.service.ai.AiQuestionParser.Inputs;
import com.expensetracker.core.service.ai.AiQuestionParser.Parsed;
import com.expensetracker.core.service.ai.AiQuestionParser.UserCategory;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Pure unit tests: no Spring, no database. "Today" is fixed so date maths is deterministic. */
class AiQuestionParserTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 11); // a Friday

    private final AiQuestionParser parser = new AiQuestionParser();

    private final Inputs inputs = new Inputs(
            List.of(new UserCategory("Food", "expense"), new UserCategory("Travel", "expense"),
                    new UserCategory("Bills", "expense"), new UserCategory("Shopping", "expense"),
                    new UserCategory("Health", "expense"), new UserCategory("Entertainment", "expense"),
                    new UserCategory("Salary", "income"), new UserCategory("Other", "expense")),
            List.of("swiggy order", "netflix", "uber ride", "zomato"));

    private Parsed parse(String q) {
        return parser.parse(q, inputs, TODAY, null);
    }

    private Parsed parseOn(String q, LocalDate today) {
        return parser.parse(q, inputs, today, null);
    }

    private void expect(AiIntent intent, String... questions) {
        for (String q : questions) {
            Parsed p = parse(q);
            assertEquals(intent, p.intent(), "intent for: " + q + " (score " + p.score() + ")");
            assertEquals(ReplyType.ANSWER.equals(p.replyType()) || p.replyType() == ReplyType.HELP
                    || p.replyType() == ReplyType.SMALL_TALK, true, "reply type for: " + q);
        }
    }

    // ---- intents: at least three example questions each -----------------------------------------------------

    @Test
    void totalSpent() {
        expect(AiIntent.TOTAL_SPENT, "How much did I spend this month?", "total spent last month",
                "what are my expenses today", "how much have I spent in total");
    }

    @Test
    void totalIncome() {
        expect(AiIntent.TOTAL_INCOME, "How much did I earn in October?", "what was my total income this year",
                "how much did I earn last month");
    }

    @Test
    void remainingBalanceIsNeverTotalSpent() {
        expect(AiIntent.REMAINING_BALANCE, "How much is left this month?", "remaining balance this month",
                "what's my available balance", "how much money is left", "balance left");
    }

    @Test
    void categorySpent() {
        expect(AiIntent.CATEGORY_SPENT, "How much did I spend on food last month?", "food spending this week",
                "how much on travel today?", "how much did I earn from salary");
        Parsed p = parse("How much did I spend on food last month?");
        assertEquals("Food", p.category());
        assertEquals("last month", p.periods().get(0).label());
    }

    @Test
    void topCategories() {
        expect(AiIntent.TOP_CATEGORIES, "Where did my money go?", "top categories this month",
                "give me a breakdown by category", "analyze spending");
    }

    @Test
    void largestTransaction() {
        expect(AiIntent.LARGEST_TRANSACTION, "What was my biggest expense this week?", "largest transaction this month",
                "most expensive purchase last month");
    }

    @Test
    void savings() {
        expect(AiIntent.SAVINGS, "Did I save money this month?", "what is my savings rate",
                "how much have I saved this year");
    }

    @Test
    void comparePeriods() {
        expect(AiIntent.COMPARE_PERIODS, "Compare this month with last month", "this month vs last month",
                "difference between October and September");
        assertEquals(2, parse("Compare this month with last month").periods().size());
    }

    @Test
    void payeeSearch() {
        expect(AiIntent.PAYEE_SEARCH, "How much did I pay Swiggy?", "how much did I spend at netflix",
                "paid uber this month");
        assertEquals("swiggy", parse("How much did I pay Swiggy?").payee());
    }

    @Test
    void unknownPayeeIsNotGuessed() {
        Parsed p = parse("how much did I pay Blinkit");
        assertEquals(AiIntent.PAYEE_SEARCH, p.intent());
        assertEquals("blinkit", p.unknownTopic());
    }

    @Test
    void budgetStatus() {
        expect(AiIntent.BUDGET_STATUS, "Am I over budget?", "budget status", "did I overspend");
        assertTrue(parse("create a budget").budgetCreate());
    }

    @Test
    void canAfford() {
        expect(AiIntent.CAN_AFFORD, "Can I afford 20000?", "can i afford ₹1,20,000", "can i afford 20k this month",
                "Can I afford Rs 500?");
    }

    @Test
    void recurring() {
        expect(AiIntent.RECURRING, "What subscriptions do I pay?", "any recurring payments",
                "show my repeating monthly payments");
    }

    @Test
    void savingTips() {
        expect(AiIntent.SAVING_TIPS, "How can I save more?", "give me some tips", "advice to spend less");
    }

    @Test
    void help() {
        expect(AiIntent.HELP, "What can you do?", "help", "what can I ask");
        assertEquals(ReplyType.HELP, parse("help").replyType());
    }

    // ---- confidence bands -------------------------------------------------------------------------------------

    @Test
    void lowConfidenceIsHelpNotAGuess() {
        for (String q : List.of("xyz", "blah blah", "purple monkey dishwasher")) {
            Parsed p = parse(q);
            assertEquals(AiIntent.UNKNOWN, p.intent(), q);
            assertEquals(ReplyType.HELP, p.replyType(), q);
        }
    }

    @Test
    void middleConfidenceAsksToClarifyAndNeverPicksTotalSpent() {
        Parsed p = parse("my paper total still avai");
        assertEquals(AiIntent.UNKNOWN, p.intent());
        assertEquals(ReplyType.CLARIFY, p.replyType());
        List<AiIntent> offered = p.candidates().stream().map(AiQuestionParser.Candidate::intent).toList();
        assertTrue(offered.contains(AiIntent.REMAINING_BALANCE));
        assertTrue(offered.contains(AiIntent.TOTAL_SPENT));
        for (AiQuestionParser.Candidate c : p.candidates()) {
            assertTrue(c.score() >= 0.3 && c.score() < 0.6, "clarify band: " + c);
        }
    }

    @Test
    void typosAreTolerated() {
        Parsed p = parse("hw much did i spnd this mnth");
        assertEquals(AiIntent.TOTAL_SPENT, p.intent());
        assertEquals("this month", p.periods().get(0).label());
        assertEquals(AiIntent.TOP_CATEGORIES, parse("wher did my mony go").intent());
        assertEquals(AiIntent.REMAINING_BALANCE, parse("how much is remainin this month").intent());
        assertEquals(AiIntent.TOTAL_SPENT, parse("HOW MUCH DID I SPEND!!!   THIS   MONTH???").intent());
    }

    @Test
    void shortWordsGetNoTypoTolerance() {
        // "pay" is a 3-letter keyword: "pya" must not be rewritten into it.
        assertEquals(ReplyType.HELP, parse("pya").replyType());
    }

    // ---- small talk -------------------------------------------------------------------------------------------

    @Test
    void smallTalk() {
        for (String q : List.of("hi", "hello there", "hey", "good morning", "Hiii")) {
            assertEquals(AiIntent.GREETING, parse(q).intent(), q);
        }
        for (String q : List.of("I am Vishal", "my name is Asha", "I'm Ravi")) {
            assertEquals(AiIntent.INTRODUCTION, parse(q).intent(), q);
        }
        assertEquals(AiIntent.GREETING, parse("hi I am Vishal").intent());
        for (String q : List.of("thanks", "thank you", "ok", "great")) {
            assertEquals(AiIntent.THANKS, parse(q).intent(), q);
        }
        for (String q : List.of("bye", "see you", "goodbye", "good night")) {
            assertEquals(AiIntent.GOODBYE, parse(q).intent(), q);
        }
        for (String q : List.of("how are you", "who are you", "what's up")) {
            assertEquals(AiIntent.SMALL_TALK, parse(q).intent(), q);
        }
        assertEquals(ReplyType.SMALL_TALK, parse("hi").replyType());
    }

    @Test
    void greetingFollowedByAFinanceQuestionStillAnswersIt() {
        assertEquals(AiIntent.TOTAL_SPENT, parse("hi, how much did I spend this month?").intent());
        assertEquals(AiIntent.REMAINING_BALANCE, parse("hello how much is left").intent());
    }

    @Test
    void notAnIntroduction() {
        assertEquals(ReplyType.HELP, parse("I'm broke").replyType());
        assertEquals(AiIntent.SAVINGS, parse("I am saving money").intent());
    }

    // ---- periods -----------------------------------------------------------------------------------------------

    private AiPeriod period(String q) {
        List<AiPeriod> periods = parse("how much did i spend " + q).periods();
        assertFalse(periods.isEmpty(), q);
        return periods.get(0);
    }

    @Test
    void keywordPeriods() {
        assertEquals(LocalDate.of(2026, 12, 11), period("today").from());
        assertEquals(LocalDate.of(2026, 12, 10), period("yesterday").to());
        AiPeriod thisWeek = period("this week");
        assertEquals(LocalDate.of(2026, 12, 7), thisWeek.from()); // Monday
        assertEquals(LocalDate.of(2026, 12, 13), thisWeek.to()); // Sunday
        AiPeriod lastWeek = period("last week");
        assertEquals(LocalDate.of(2026, 11, 30), lastWeek.from());
        assertEquals(LocalDate.of(2026, 12, 6), lastWeek.to());
        assertEquals(LocalDate.of(2026, 12, 1), period("this month").from());
        assertEquals(LocalDate.of(2026, 12, 31), period("this month").to());
        assertEquals(LocalDate.of(2026, 11, 1), period("last month").from());
        assertEquals(LocalDate.of(2026, 11, 30), period("last month").to());
        assertEquals(LocalDate.of(2026, 1, 1), period("this year").from());
        assertEquals(LocalDate.of(2025, 12, 31), period("last year").to());
        assertEquals(LocalDate.of(2026, 12, 5), period("in the last 7 days").from());
        assertTrue(period("overall").allTime());
    }

    @Test
    void noPeriodMeansNone() {
        assertTrue(parse("how much did i spend").periods().isEmpty());
    }

    @Test
    void namedMonthsUseTheMostRecentPastOrCurrentOccurrence() {
        AiPeriod oct = period("in October");
        assertEquals(LocalDate.of(2026, 10, 1), oct.from());
        assertEquals(LocalDate.of(2026, 10, 31), oct.to());
        assertEquals("October", oct.label());
        // From March, "October" can only mean last year's.
        LocalDate march = LocalDate.of(2026, 3, 10);
        AiPeriod octLastYear = parseOn("how much did I spend in october", march).periods().get(0);
        assertEquals(LocalDate.of(2025, 10, 1), octLastYear.from());
        assertEquals("October 2025", octLastYear.label());
        assertEquals(LocalDate.of(2026, 12, 1), period("in december").from());
        assertEquals(LocalDate.of(2024, 2, 29), parseOn("spent in february 2024", march).periods().get(0).to());
    }

    @Test
    void leapYearsAndMonthBoundaries() {
        LocalDate leapMarch = LocalDate.of(2028, 3, 15);
        assertEquals(LocalDate.of(2028, 2, 29), parseOn("how much did I spend in february", leapMarch).periods().get(0).to());
        assertEquals(LocalDate.of(2027, 2, 28), parseOn("how much did I spend in february 2027", leapMarch).periods().get(0).to());
        assertEquals(LocalDate.of(2028, 2, 29), parseOn("how much did I spend last month", leapMarch).periods().get(0).to());
        // January 1st: "last month" is December of the previous year.
        LocalDate newYear = LocalDate.of(2026, 1, 1);
        AiPeriod lastMonth = parseOn("how much did I spend last month", newYear).periods().get(0);
        assertEquals(LocalDate.of(2025, 12, 1), lastMonth.from());
        assertEquals(LocalDate.of(2025, 12, 31), lastMonth.to());
        // Last day of a 31-day month, then the 30-day month before it.
        LocalDate dec31 = LocalDate.of(2026, 12, 31);
        assertEquals(LocalDate.of(2026, 11, 30), parseOn("how much did I spend last month", dec31).periods().get(0).to());
        assertEquals(LocalDate.of(2026, 12, 31), parseOn("how much did I spend this month", dec31).periods().get(0).to());
    }

    @Test
    void dateRanges() {
        for (String q : List.of("between 1 and 15 Nov", "from 1 nov to 15 nov", "1-15 nov", "between 1st and 15th november")) {
            AiPeriod p = period(q);
            assertEquals(LocalDate.of(2026, 11, 1), p.from(), q);
            assertEquals(LocalDate.of(2026, 11, 15), p.to(), q);
        }
        AiPeriod clamped = period("between 30 and 31 nov");
        assertEquals(LocalDate.of(2026, 11, 30), clamped.from());
        assertEquals(LocalDate.of(2026, 11, 30), clamped.to());
        AiPeriod reversed = period("between 15 and 1 nov");
        assertEquals(LocalDate.of(2026, 11, 1), reversed.from());
        assertEquals(LocalDate.of(2026, 11, 15), reversed.to());
        AiPeriod acrossYears = parseOn("how much did I spend between 20 dec and 3 jan", LocalDate.of(2026, 1, 5))
                .periods().get(0);
        assertEquals(LocalDate.of(2025, 12, 20), acrossYears.from());
        assertEquals(LocalDate.of(2026, 1, 3), acrossYears.to());
        AiPeriod feb = parseOn("spent between 1 and 29 feb 2028", LocalDate.of(2028, 3, 1)).periods().get(0);
        assertEquals(LocalDate.of(2028, 2, 29), feb.to());
    }

    @Test
    void mayNeedsAPrepositionSoTheVerbIsNotAMonth() {
        assertTrue(parse("how much may I spend").periods().isEmpty());
        assertEquals(LocalDate.of(2026, 5, 1), period("in may").from());
    }

    @Test
    void comparePicksTheLaterPeriodFirstRegardlessOfWordOrder() {
        Parsed p = parse("compare last month with this month");
        assertEquals(2, p.periods().size());
        assertEquals("last month", p.periods().get(0).label());
    }

    // ---- category, payee, case ---------------------------------------------------------------------------------

    @Test
    void categoriesMatchAnyCaseAndSynonyms() {
        assertEquals("Food", parse("HOW MUCH DID I SPEND ON FOOD").category());
        assertEquals("Food", parse("how much did i spend on groceries").category());
        assertEquals("Travel", parse("how much did i spend on cab rides").category());
        assertEquals("Health", parse("how much did i spend on medicine").category());
        assertNull(parse("how much did i spend on yachts").category());
        assertEquals("yachts", parse("how much did i spend on yachts").unknownTopic());
        Inputs custom = new Inputs(List.of(new UserCategory("Food & Dining", "expense")), List.of());
        assertEquals("Food & Dining", parser.parse("how much did I spend on dining", custom, TODAY, null).category());
    }

    @Test
    void payeesMatchAnyCase() {
        assertEquals("swiggy", parse("HOW MUCH DID I PAY SWIGGY").payee());
        assertEquals("netflix", parse("how much did i pay Netflix?").payee());
        assertEquals("uber", parse("paid UBER this month").payee());
    }

    // ---- amounts -----------------------------------------------------------------------------------------------

    @Test
    void amountParsing() {
        assertEquals(0, new BigDecimal("20000").compareTo(AiTextUtil.parseAmount("can I afford 20k")));
        assertEquals(0, new BigDecimal("120000").compareTo(AiTextUtil.parseAmount("₹1,20,000")));
        assertEquals(0, new BigDecimal("500").compareTo(AiTextUtil.parseAmount("Rs 500")));
        assertEquals(0, new BigDecimal("150000").compareTo(AiTextUtil.parseAmount("afford 1.5 lakh")));
        assertEquals(0, new BigDecimal("2500.50").compareTo(AiTextUtil.parseAmount("Rs. 2,500.50 please")));
        assertEquals(0, new BigDecimal("20000").compareTo(AiTextUtil.parseAmount("20000")));
        assertEquals(0, new BigDecimal("75000").compareTo(AiTextUtil.parseAmount("75,000 rupees")));
        assertNull(AiTextUtil.parseAmount("how much did i spend"));
        assertEquals(0, new BigDecimal("500").compareTo(parse("can i afford Rs 500?").amount()));
        assertEquals(0, new BigDecimal("20000").compareTo(parse("Can I afford 20k this month").amount()));
        assertNotNull(parse("can i afford ₹1,20,000").amount());
    }

    @Test
    void editDistanceAndNormalising() {
        assertEquals(1, AiTextUtil.editDistance("spnd", "spend"));
        assertEquals(0, AiTextUtil.editDistance("month", "month"));
        assertEquals("how much did i spend", AiTextUtil.normalize("  How  MUCH did I, spend?!  "));
        assertEquals("im vishal", AiTextUtil.normalize("I'm Vishal"));
    }

    // ---- follow-ups --------------------------------------------------------------------------------------------

    @Test
    void followUpUsesTheLastPeriodOrCategory() {
        AiPeriod lastMonth = AiPeriod.of("last month", LocalDate.of(2026, 11, 1), LocalDate.of(2026, 11, 30));
        AiConversationContext.State afterSpent = new AiConversationContext.State(AiIntent.TOTAL_SPENT,
                AiPeriod.of("this month", LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31)), null);
        Parsed another = parser.parse("what about last month?", inputs, TODAY, afterSpent);
        assertTrue(another.followUp());
        assertEquals(AiIntent.TOTAL_SPENT, another.intent());
        assertEquals("last month", another.periods().get(0).label());

        AiConversationContext.State afterLastMonth = new AiConversationContext.State(AiIntent.TOTAL_SPENT, lastMonth, null);
        Parsed food = parser.parse("and food?", inputs, TODAY, afterLastMonth);
        assertTrue(food.followUp());
        assertEquals(AiIntent.CATEGORY_SPENT, food.intent());
        assertEquals("Food", food.category());
        assertEquals("last month", food.periods().get(0).label());

        // Then "and travel?" keeps the same period; "what about this month?" keeps the category.
        AiConversationContext.State afterFood = new AiConversationContext.State(AiIntent.CATEGORY_SPENT, lastMonth, "Food");
        Parsed monthOfFood = parser.parse("what about this month?", inputs, TODAY, afterFood);
        assertEquals(AiIntent.CATEGORY_SPENT, monthOfFood.intent());
        assertEquals("Food", monthOfFood.category());
        assertEquals("this month", monthOfFood.periods().get(0).label());
    }

    @Test
    void withoutContextAFollowUpIsNotGuessed() {
        assertEquals(ReplyType.HELP, parse("what about last month?").replyType());
    }

    @Test
    void aFullQuestionIgnoresTheContext() {
        AiConversationContext.State state = new AiConversationContext.State(AiIntent.CATEGORY_SPENT,
                AiPeriod.of("last month", LocalDate.of(2026, 11, 1), LocalDate.of(2026, 11, 30)), "Food");
        Parsed p = parser.parse("How much did I earn this month?", inputs, TODAY, state);
        assertEquals(AiIntent.TOTAL_INCOME, p.intent());
        assertFalse(p.followUp());
        assertEquals("this month", p.periods().get(0).label());
    }

    // ---- every suggestion chip must be a question the parser can answer -----------------------------------------

    @Test
    void everySuggestionIsAValidQuestion() {
        List<String> chips = List.of(RuleBasedAiProvider.Q_SPENT, RuleBasedAiProvider.Q_LEFT,
                RuleBasedAiProvider.Q_WHERE, RuleBasedAiProvider.Q_COMPARE, RuleBasedAiProvider.Q_BUDGET,
                RuleBasedAiProvider.Q_SAVE, RuleBasedAiProvider.Q_TIPS, RuleBasedAiProvider.Q_BIGGEST,
                RuleBasedAiProvider.Q_INCOME, RuleBasedAiProvider.Q_SUBS, RuleBasedAiProvider.Q_AFFORD,
                RuleBasedAiProvider.Q_HELP, "Remaining balance this month", "Total spent this month",
                "Total income this month", "Help");
        for (String chip : chips) {
            Parsed p = parse(chip);
            assertTrue(p.replyType() == ReplyType.ANSWER || p.replyType() == ReplyType.HELP,
                    "chip is not answerable: " + chip + " -> " + p.intent() + " " + p.score());
            assertTrue(p.score() >= 0.6, "chip confidence: " + chip + " " + p.score());
        }
        assertEquals(AiIntent.REMAINING_BALANCE, parse("Remaining balance this month").intent());
        assertEquals(AiIntent.TOTAL_SPENT, parse("Total spent this month").intent());
    }
}
