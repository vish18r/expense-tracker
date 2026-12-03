package com.expensetracker.dashboard;


import com.expensetracker.api.rest.dashboard.DashboardController;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.expensetracker.api.rest.category.dto.CategoryRequest;
import com.expensetracker.support.TestUserFactory;
import com.expensetracker.api.rest.transaction.dto.TransactionRequest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Integration tests for {@link DashboardController} covering savings rate, average daily
 * spend, top-5 category ordering, trend length, and cross-user data isolation.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class DashboardIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private TestUserFactory testUserFactory;

    private final ObjectMapper objectMapper = new ObjectMapper().registerModule(new JavaTimeModule());

    /**
     * Verifies that savings rate is computed as net/income*100 when income is nonzero.
     */
    @Test
    void savingsRateComputedWhenIncomeIsNonzero() throws Exception {
        String token = testUserFactory.createUserAndToken("dash-savings@example.com");
        UUID categoryId = createCategory(token, "Salary", "income");
        String month = YearMonth.now().minusMonths(3).toString();
        LocalDate date = YearMonth.parse(month).atDay(5);

        createTransaction(token, categoryId, "income", "1000.00", date);
        createTransaction(token, categoryId, "expense", "400.00", date);

        mockMvc.perform(get("/api/dashboard").param("month", month)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.income").value(1000.00))
                .andExpect(jsonPath("$.expense").value(400.00))
                .andExpect(jsonPath("$.net").value(600.00))
                .andExpect(jsonPath("$.savingsRatePercent").value(60.00));
    }

    /**
     * Verifies that savings rate is null when income is zero for the month.
     */
    @Test
    void savingsRateIsNullWhenIncomeIsZero() throws Exception {
        String token = testUserFactory.createUserAndToken("dash-no-income@example.com");
        UUID categoryId = createCategory(token, "Food", "expense");
        String month = YearMonth.now().minusMonths(4).toString();
        LocalDate date = YearMonth.parse(month).atDay(10);

        createTransaction(token, categoryId, "expense", "150.00", date);

        mockMvc.perform(get("/api/dashboard").param("month", month)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.income").value(0))
                .andExpect(jsonPath("$.savingsRatePercent").doesNotExist());
    }

    /**
     * Verifies average daily spend for the current month divides by today's day-of-month.
     */
    @Test
    void averageDailySpendForCurrentMonthUsesTodaysDayOfMonth() throws Exception {
        String token = testUserFactory.createUserAndToken("dash-current@example.com");
        UUID categoryId = createCategory(token, "Food", "expense");
        String month = YearMonth.now().toString();

        createTransaction(token, categoryId, "expense", "100.00", LocalDate.now());

        int expectedDays = LocalDate.now().getDayOfMonth();
        BigDecimal expectedAverage = new BigDecimal("100.00")
                .divide(BigDecimal.valueOf(expectedDays), 2, java.math.RoundingMode.HALF_UP);

        mockMvc.perform(get("/api/dashboard").param("month", month)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.daysCounted").value(expectedDays))
                .andExpect(jsonPath("$.averageDailySpend").value(expectedAverage.doubleValue()));
    }

    /**
     * Verifies average daily spend for a past month divides by that month's full length.
     */
    @Test
    void averageDailySpendForPastMonthUsesMonthLength() throws Exception {
        String token = testUserFactory.createUserAndToken("dash-past@example.com");
        UUID categoryId = createCategory(token, "Food", "expense");
        YearMonth pastMonth = YearMonth.now().minusMonths(5);
        String month = pastMonth.toString();

        createTransaction(token, categoryId, "expense", "310.00", pastMonth.atDay(1));

        int expectedDays = pastMonth.lengthOfMonth();
        BigDecimal expectedAverage = new BigDecimal("310.00")
                .divide(BigDecimal.valueOf(expectedDays), 2, java.math.RoundingMode.HALF_UP);

        mockMvc.perform(get("/api/dashboard").param("month", month)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.daysCounted").value(expectedDays))
                .andExpect(jsonPath("$.averageDailySpend").value(expectedAverage.doubleValue()));
    }

    /**
     * Verifies that byCategory lists only the top 5 expense categories, sorted highest to lowest.
     */
    @Test
    void byCategoryListsTopFiveSortedDescending() throws Exception {
        String token = testUserFactory.createUserAndToken("dash-categories@example.com");
        String month = YearMonth.now().minusMonths(6).toString();
        LocalDate date = YearMonth.parse(month).atDay(1);

        String[] names = {"A", "B", "C", "D", "E", "F"};
        String[] amounts = {"10.00", "60.00", "50.00", "40.00", "30.00", "20.00"};

        for (int i = 0; i < names.length; i++) {
            UUID categoryId = createCategory(token, names[i], "expense");
            createTransaction(token, categoryId, "expense", amounts[i], date);
        }

        mockMvc.perform(get("/api/dashboard").param("month", month)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.byCategory.length()").value(5))
                .andExpect(jsonPath("$.byCategory[0].category").value("B"))
                .andExpect(jsonPath("$.byCategory[0].total").value(60.00))
                .andExpect(jsonPath("$.byCategory[1].category").value("C"))
                .andExpect(jsonPath("$.byCategory[4].category").value("F"));
    }

    /**
     * Verifies that one user's dashboard never includes another user's transactions.
     */
    @Test
    void dashboardOnlyIncludesCallersOwnTransactions() throws Exception {
        String ownerToken = testUserFactory.createUserAndToken("dash-owner@example.com");
        String otherToken = testUserFactory.createUserAndToken("dash-other@example.com");
        String month = YearMonth.now().minusMonths(7).toString();
        LocalDate date = YearMonth.parse(month).atDay(1);

        UUID ownerCategory = createCategory(ownerToken, "Food", "expense");
        UUID otherCategory = createCategory(otherToken, "Food", "expense");

        createTransaction(ownerToken, ownerCategory, "expense", "50.00", date);
        createTransaction(otherToken, otherCategory, "expense", "9999.00", date);

        mockMvc.perform(get("/api/dashboard").param("month", month)
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.expense").value(50.00));
    }

    /**
     * Verifies that trend has exactly "months" entries, ending with the requested month.
     */
    @Test
    void trendHasRequestedLengthEndingAtRequestedMonth() throws Exception {
        String token = testUserFactory.createUserAndToken("dash-trend@example.com");
        String month = YearMonth.now().minusMonths(2).toString();

        mockMvc.perform(get("/api/dashboard").param("month", month).param("months", "4")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.trend.length()").value(4))
                .andExpect(jsonPath("$.trend[3].month").value(month));
    }

    private UUID createCategory(String token, String name, String type) throws Exception {
        String response = mockMvc.perform(post("/api/categories")
                        .header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(new CategoryRequest(name, type))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return UUID.fromString(objectMapper.readTree(response).get("id").asText());
    }

    private void createTransaction(String token, UUID categoryId, String type, String amount,
                                    LocalDate date) throws Exception {
        TransactionRequest request = new TransactionRequest(
                categoryId, type, new BigDecimal(amount), "note", "cash", date, null, null, null
        );
        mockMvc.perform(post("/api/transactions")
                        .header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated());
    }
}
