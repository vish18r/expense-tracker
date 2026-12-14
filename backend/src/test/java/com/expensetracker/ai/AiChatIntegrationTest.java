package com.expensetracker.ai;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.expensetracker.common.util.TimeSupport;
import com.expensetracker.core.service.ai.AiMessageRetentionJob;
import com.expensetracker.core.service.ai.RuleBasedAiProvider;
import com.expensetracker.domain.entity.ai.AiMessageEntity;
import com.expensetracker.domain.entity.budget.BudgetEntity;
import com.expensetracker.domain.entity.category.CategoryEntity;
import com.expensetracker.domain.entity.transaction.TransactionEntity;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.repository.ai.AiMessageRepository;
import com.expensetracker.domain.repository.budget.BudgetRepository;
import com.expensetracker.domain.repository.category.CategoryRepository;
import com.expensetracker.domain.repository.transaction.TransactionRepository;
import com.expensetracker.domain.repository.user.UserRepository;
import com.expensetracker.support.TestUserFactory;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

/** End-to-end tests of POST /api/ai/chat on synthetic data (H2). No real data, no real accounts. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class AiChatIntegrationTest {

    private static final Pattern MONEY_OR_DIGIT = Pattern.compile("[₹\\d]|\\bRs\\b");

    @Autowired private MockMvc mockMvc;
    @Autowired private TestUserFactory users;
    @Autowired private UserRepository userRepository;
    @Autowired private CategoryRepository categoryRepository;
    @Autowired private TransactionRepository transactionRepository;
    @Autowired private BudgetRepository budgetRepository;
    @Autowired private AiMessageRepository aiMessageRepository;
    @Autowired private AiMessageRetentionJob retentionJob;

    private final ObjectMapper json = new ObjectMapper();

    private String ownerToken;
    private String followToken;
    private String budgetToken;
    private String otherToken;
    private UUID ownerId;

    @BeforeAll
    void seed() {
        ownerToken = users.createUserAndToken("ai-owner@example.com");
        followToken = users.createUserAndToken("ai-follow@example.com");
        budgetToken = users.createUserAndToken("ai-budget@example.com");
        otherToken = users.createUserAndToken("ai-other@example.com");
        ownerId = idOf("ai-owner@example.com");

        UserEntity owner = userRepository.findById(ownerId).orElseThrow();
        owner.setFirstName("Ravi");
        owner.setLastName("Kumar");
        userRepository.save(owner);

        seedMoney(ownerId);
        seedMoney(idOf("ai-follow@example.com"));
        UUID budgetUser = idOf("ai-budget@example.com");
        seedMoney(budgetUser);
        budgetRepository.save(BudgetEntity.builder().userId(budgetUser).category("Food")
                .monthlyLimit(new BigDecimal("4000")).build());
        // ai-other has no data at all.
    }

    private UUID idOf(String email) {
        return userRepository.findByEmailIgnoreCase(email).orElseThrow().getId();
    }

    /**
     * This month: salary 50,000; food 3,000 (Swiggy) + 1,200 (Zomato); travel 800 (Uber); bills 2,000;
     * entertainment 649 (Netflix) = 7,649 spent. Last month: food 2,500 + Netflix. Netflix also two and
     * three months ago.
     */
    private void seedMoney(UUID userId) {
        Map<String, UUID> cat = new HashMap<>();
        for (String[] c : new String[][]{{"Food", "expense"}, {"Travel", "expense"}, {"Bills", "expense"},
                {"Entertainment", "expense"}, {"Salary", "income"}}) {
            CategoryEntity saved = categoryRepository.save(CategoryEntity.builder().userId(userId).name(c[0]).type(c[1]).build());
            cat.put(c[0], saved.getId());
        }
        YearMonth now = YearMonth.from(TimeSupport.today());
        LocalDate first = now.atDay(1);
        LocalDate lastMonth = now.minusMonths(1).atDay(10);
        add(userId, cat.get("Salary"), "income", "50000", "Monthly salary", first);
        add(userId, cat.get("Food"), "expense", "3000", "Swiggy order", first);
        add(userId, cat.get("Food"), "expense", "1200", "Zomato", first);
        add(userId, cat.get("Travel"), "expense", "800", "Uber ride", first);
        add(userId, cat.get("Bills"), "expense", "2000", "Electricity", first);
        add(userId, cat.get("Food"), "expense", "2500", "Weekly groceries", lastMonth);
        for (int back = 0; back <= 3; back++) {
            add(userId, cat.get("Entertainment"), "expense", "649", "Netflix", now.minusMonths(back).atDay(2));
        }
    }

    private void add(UUID userId, UUID categoryId, String type, String amount, String note, LocalDate date) {
        transactionRepository.save(TransactionEntity.builder().userId(userId).categoryId(categoryId).type(type)
                .amount(new BigDecimal(amount)).note(note).payment("cash").transactionDate(date).build());
    }

    private JsonNode ask(String token, String message) throws Exception {
        String body = json.writeValueAsString(Map.of("message", message));
        String response = mockMvc.perform(post("/api/ai/chat").header("Authorization", "Bearer " + token)
                        .contentType("application/json").content(body))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readTree(response);
    }

    private static void assertNoMoney(JsonNode reply) {
        assertFalse(MONEY_OR_DIGIT.matcher(reply.get("text").asText()).find(), "text has money/digits: " + reply.get("text"));
        if (reply.has("suggestions")) {
            for (JsonNode s : reply.get("suggestions")) {
                assertFalse(MONEY_OR_DIGIT.matcher(s.asText()).find(), "chip has money/digits: " + s);
            }
        }
        assertFalse(reply.has("cards"), "only ANSWER replies may carry cards");
    }

    // ---- the seven examples -------------------------------------------------------------------------------------

    @Test
    void hiIsAGreetingWithNoMoney() throws Exception {
        JsonNode r = ask(ownerToken, "hi");
        assertEquals("SMALL_TALK", r.get("replyType").asText());
        assertEquals("GREETING", r.get("intent").asText());
        assertTrue(r.get("text").asText().contains("Ravi"));
        assertNoMoney(r);
    }

    @Test
    void introductionUsesTheProfileNameNotTheTypedOne() throws Exception {
        JsonNode r = ask(ownerToken, "hi I am Vishal");
        assertEquals("SMALL_TALK", r.get("replyType").asText());
        assertEquals("GREETING", r.get("intent").asText());
        assertTrue(r.get("text").asText().contains("Ravi"), r.get("text").asText());
        assertFalse(r.get("text").asText().contains("Vishal"));
        assertNoMoney(r);
        // The typed name is never saved to the profile.
        assertEquals("Ravi", userRepository.findById(ownerId).orElseThrow().getFirstName());

        JsonNode plain = ask(ownerToken, "my name is Vishal");
        assertEquals("INTRODUCTION", plain.get("intent").asText());
        assertTrue(plain.get("text").asText().contains("Ravi"));
        assertFalse(plain.get("text").asText().contains("Vishal"));
    }

    @Test
    void vagueQuestionIsClarifiedNotAnswered() throws Exception {
        JsonNode r = ask(ownerToken, "my paper total still avai");
        assertEquals("CLARIFY", r.get("replyType").asText());
        assertTrue(r.get("text").asText().startsWith("I'm not sure what you're asking"));
        List<String> chips = new ArrayList<>();
        r.get("suggestions").forEach(n -> chips.add(n.asText()));
        assertTrue(chips.contains("Remaining balance this month"), chips.toString());
        assertTrue(chips.contains("Total spent this month"), chips.toString());
        assertNoMoney(r);
        assertFalse(r.toString().contains("7,649"), "must not return the spending total");
    }

    @Test
    void leftThisMonthIsTheRemainingBalance() throws Exception {
        JsonNode r = ask(ownerToken, "how much is left this month");
        assertEquals("ANSWER", r.get("replyType").asText());
        assertEquals("REMAINING_BALANCE", r.get("intent").asText());
        assertTrue(r.get("text").asText().startsWith("Your balance this month is"), r.get("text").asText());
        assertTrue(r.get("text").asText().contains("42,351.00"), r.get("text").asText());
        assertFalse(r.get("text").asText().contains("7,649"));
        assertEquals("this month", r.get("period").get("label").asText());
    }

    @Test
    void spendThisMonthIsTheSpendingTotal() throws Exception {
        JsonNode r = ask(ownerToken, "how much did I spend this month");
        assertEquals("ANSWER", r.get("replyType").asText());
        assertEquals("TOTAL_SPENT", r.get("intent").asText());
        assertTrue(r.get("text").asText().contains("7,649.00"), r.get("text").asText());

        JsonNode typo = ask(ownerToken, "hw much did i spnd this mnth");
        assertEquals("TOTAL_SPENT", typo.get("intent").asText());
        assertTrue(typo.get("text").asText().contains("7,649.00"));
    }

    @Test
    void nonsenseGetsTheHelpReply() throws Exception {
        JsonNode r = ask(ownerToken, "xyz");
        assertEquals("HELP", r.get("replyType").asText());
        assertEquals("I can answer questions about your spending, income, budgets, and savings. "
                + "Try: How much did I spend this month?", r.get("text").asText());
        assertNoMoney(r);
        JsonNode help = ask(ownerToken, "what can you do");
        assertEquals("HELP", help.get("replyType").asText());
        assertNoMoney(help);
    }

    @Test
    void thanksAndGoodbye() throws Exception {
        JsonNode thanks = ask(ownerToken, "thanks");
        assertEquals("SMALL_TALK", thanks.get("replyType").asText());
        assertEquals("THANKS", thanks.get("intent").asText());
        assertNoMoney(thanks);
        JsonNode bye = ask(ownerToken, "bye");
        assertEquals("GOODBYE", bye.get("intent").asText());
        assertNoMoney(bye);
        JsonNode who = ask(ownerToken, "who are you");
        assertEquals("SMALL_TALK", who.get("replyType").asText());
        assertNoMoney(who);
    }

    // ---- data answers -------------------------------------------------------------------------------------------

    @Test
    void whereDidMyMoneyGo() throws Exception {
        JsonNode r = ask(ownerToken, "where did my money go");
        assertEquals("TOP_CATEGORIES", r.get("intent").asText());
        JsonNode rows = r.get("cards").get(0).get("rows");
        assertEquals("categories", r.get("cards").get(0).get("type").asText());
        assertEquals("Food", rows.get(0).get("name").asText());
        assertEquals(4200, rows.get(0).get("amount").asInt());
        assertEquals(55, rows.get(0).get("percent").asInt());
        assertTrue(rows.size() <= 5);
    }

    @Test
    void categoryAndPayeeAndLargest() throws Exception {
        JsonNode food = ask(ownerToken, "How much did I spend on food last month?");
        assertEquals("CATEGORY_SPENT", food.get("intent").asText());
        assertTrue(food.get("text").asText().contains("2,500.00"), food.get("text").asText());
        assertEquals("last month", food.get("period").get("label").asText());

        JsonNode swiggy = ask(ownerToken, "How much did I pay Swiggy?");
        assertEquals("PAYEE_SEARCH", swiggy.get("intent").asText());
        assertTrue(swiggy.get("text").asText().contains("3,000.00 across 1 payment"), swiggy.get("text").asText());

        JsonNode unknown = ask(ownerToken, "How much did I pay Blinkit?");
        assertTrue(unknown.get("text").asText().startsWith("I couldn't find any payments to Blinkit"));

        JsonNode biggest = ask(ownerToken, "What was my biggest expense this month?");
        assertEquals("LARGEST_TRANSACTION", biggest.get("intent").asText());
        assertTrue(biggest.get("text").asText().contains("3,000.00"), biggest.get("text").asText());
    }

    @Test
    void incomeSavingsCompareAndSubscriptions() throws Exception {
        JsonNode income = ask(ownerToken, "How much did I earn this month?");
        assertTrue(income.get("text").asText().contains("50,000.00"));
        JsonNode saved = ask(ownerToken, "Did I save money this month?");
        assertEquals("SAVINGS", saved.get("intent").asText());
        assertTrue(saved.get("text").asText().contains("42,351.00") && saved.get("text").asText().contains("85% of your income"),
                saved.get("text").asText());
        JsonNode cmp = ask(ownerToken, "compare this month with last month");
        assertEquals("COMPARE_PERIODS", cmp.get("intent").asText());
        assertEquals("comparison", cmp.get("cards").get(0).get("type").asText());
        assertTrue(cmp.get("cards").get(0).get("rows").size() >= 3);
        assertTrue(cmp.get("cards").get(0).get("rows").get(0).has("changePercent"));
        JsonNode subs = ask(ownerToken, "What subscriptions do I pay?");
        assertEquals("RECURRING", subs.get("intent").asText());
        assertTrue(subs.get("text").asText().matches("(?s).*Netflix about \\S{1,3}649\\.00.*"), subs.get("text").asText());
    }

    @Test
    void canAffordIsACalculationNotAdvice() throws Exception {
        JsonNode r = ask(ownerToken, "can I afford 20k?");
        assertEquals("CAN_AFFORD", r.get("intent").asText());
        assertTrue(r.get("text").asText().contains("22,351.00"), r.get("text").asText());
        assertTrue(r.get("text").asText().contains("not financial advice"));
        JsonNode over = ask(ownerToken, "can I afford ₹1,20,000");
        assertTrue(over.get("text").asText().contains("more than that by"), over.get("text").asText());
    }

    @Test
    void budgetStatus() throws Exception {
        JsonNode r = ask(budgetToken, "Am I over budget?");
        assertEquals("BUDGET_STATUS", r.get("intent").asText());
        assertTrue(r.get("text").asText().startsWith("Yes, you're over budget on Food"), r.get("text").asText());
        assertEquals("budgets", r.get("cards").get(0).get("type").asText());
        JsonNode none = ask(ownerToken, "Am I over budget?");
        assertTrue(none.get("text").asText().contains("haven't set any budgets"), none.get("text").asText());
    }

    @Test
    void followUpsRememberThePeriodAndCategory() throws Exception {
        ask(followToken, "How much did I spend on food last month?");
        JsonNode travel = ask(followToken, "and travel?");
        assertEquals("CATEGORY_SPENT", travel.get("intent").asText());
        assertEquals("last month", travel.get("period").get("label").asText());
        assertTrue(travel.get("text").asText().contains("haven't spent anything on Travel"), travel.get("text").asText());
        JsonNode thisMonth = ask(followToken, "what about this month?");
        assertEquals("this month", thisMonth.get("period").get("label").asText());
        assertTrue(thisMonth.get("text").asText().contains("800.00"), thisMonth.get("text").asText());
    }

    // ---- isolation, limits, shape, retention --------------------------------------------------------------------

    @Test
    void oneUserNeverSeesAnotherUsersNumbers() throws Exception {
        for (String q : List.of("how much did I spend this month", "where did my money go", "how much did I pay Swiggy",
                "what subscriptions do I pay", "how much is left this month", "Am I over budget?")) {
            JsonNode r = ask(otherToken, q);
            String all = r.toString();
            assertFalse(all.contains("7,649") || all.contains("50,000") || all.contains("3,000") || all.contains("Netflix"),
                    q + " leaked: " + all);
        }
        JsonNode spent = ask(otherToken, "how much did I spend this month");
        assertTrue(spent.get("text").asText().startsWith("You haven't logged any expenses"));
        // History only holds this user's messages.
        String history = mockMvc.perform(get("/api/ai/history").param("limit", "100")
                        .header("Authorization", "Bearer " + otherToken)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertFalse(history.contains("Ravi") || history.contains("7,649"));
    }

    @Test
    void longMessagesAreRejected() throws Exception {
        String body = json.writeValueAsString(Map.of("message", "a".repeat(501)));
        mockMvc.perform(post("/api/ai/chat").header("Authorization", "Bearer " + ownerToken)
                .contentType("application/json").content(body)).andExpect(status().isBadRequest());
        String ok = json.writeValueAsString(Map.of("message", "how much did I spend ".repeat(30).substring(0, 500)));
        mockMvc.perform(post("/api/ai/chat").header("Authorization", "Bearer " + ownerToken)
                .contentType("application/json").content(ok)).andExpect(status().isOk());
    }

    @Test
    void responseShapeIsAdditive() throws Exception {
        JsonNode r = ask(ownerToken, "how much did I spend this month");
        for (String field : List.of("id", "role", "content", "createdAt", "text", "suggestions", "intent", "period", "replyType")) {
            assertTrue(r.has(field), "missing " + field);
        }
        assertEquals(r.get("text").asText(), r.get("content").asText());
        assertEquals("ASSISTANT", r.get("role").asText());
        int chips = r.get("suggestions").size();
        assertTrue(chips >= 2 && chips <= 3, "chips: " + chips);
        assertNotNull(r.get("period").get("label"));
        assertTrue(r.get("period").get("from").asText().length() == 10);
        // Every chip is a valid question that gets an ANSWER (or HELP) when sent back as-is.
        for (JsonNode chip : r.get("suggestions")) {
            String type = ask(ownerToken, chip.asText()).get("replyType").asText();
            assertTrue(type.equals("ANSWER") || type.equals("HELP"), chip + " -> " + type);
        }
    }

    @Test
    void messagesOlderThanNinetyDaysArePurged() {
        UUID user = idOf("ai-other@example.com");
        Instant old = Instant.now().minus(100, ChronoUnit.DAYS);
        AiMessageEntity oldMsg = aiMessageRepository.save(AiMessageEntity.builder().userId(user)
                .role(AiMessageEntity.Role.USER).content("old").createdAt(old).build());
        AiMessageEntity fresh = aiMessageRepository.save(AiMessageEntity.builder().userId(user)
                .role(AiMessageEntity.Role.USER).content("fresh").build());
        assertTrue(retentionJob.purge() >= 1);
        assertFalse(aiMessageRepository.existsById(oldMsg.getId()));
        assertTrue(aiMessageRepository.existsById(fresh.getId()));
    }

    @Test
    void answersAreFastWithAThousandTransactions() throws Exception {
        String token = users.createUserAndToken("ai-perf@example.com");
        UUID perf = idOf("ai-perf@example.com");
        List<UUID> cats = new ArrayList<>();
        for (int i = 0; i < 10; i++) {
            cats.add(categoryRepository.save(CategoryEntity.builder().userId(perf).name("Cat" + i).type("expense").build()).getId());
        }
        UUID income = categoryRepository.save(CategoryEntity.builder().userId(perf).name("Pay").type("income").build()).getId();
        List<TransactionEntity> rows = new ArrayList<>();
        LocalDate today = TimeSupport.today();
        for (int i = 0; i < 1000; i++) {
            boolean in = i % 25 == 0;
            rows.add(TransactionEntity.builder().userId(perf).categoryId(in ? income : cats.get(i % 10))
                    .type(in ? "income" : "expense").amount(new BigDecimal(100 + i % 900)).note("Shop" + (i % 50))
                    .payment("upi").transactionDate(today.minusDays(i % 360)).build());
        }
        transactionRepository.saveAll(rows);

        List<String> questions = List.of(RuleBasedAiProvider.Q_SPENT, RuleBasedAiProvider.Q_LEFT,
                RuleBasedAiProvider.Q_WHERE, RuleBasedAiProvider.Q_COMPARE, RuleBasedAiProvider.Q_SUBS,
                RuleBasedAiProvider.Q_BIGGEST, "how much did I spend on cat3 last month", "how much did I pay shop7");
        for (String q : questions) {
            ask(token, q); // warm up
        }
        for (String q : questions) {
            long start = System.nanoTime();
            ask(token, q);
            long ms = (System.nanoTime() - start) / 1_000_000;
            assertTrue(ms < 300, q + " took " + ms + " ms");
        }
    }
}
