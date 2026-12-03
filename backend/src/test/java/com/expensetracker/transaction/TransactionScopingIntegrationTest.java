package com.expensetracker.transaction;


import com.expensetracker.api.rest.transaction.TransactionController;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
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
import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Integration tests for {@link TransactionController} covering CRUD, cross-user data scoping,
 * and the monthly summary endpoint.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class TransactionScopingIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private TestUserFactory testUserFactory;

    private final ObjectMapper objectMapper = new ObjectMapper().registerModule(new JavaTimeModule());

    /**
     * Verifies that a created transaction can be fetched by its owner.
     */
    @Test
    void ownerCanCreateAndFetchTransaction() throws Exception {
        String token = testUserFactory.createUserAndToken("owner-tx@example.com");
        TransactionRequest request = new TransactionRequest(
                UUID.randomUUID(), "expense", new BigDecimal("25.50"), "Lunch", "cash", LocalDate.of(2026, 11, 1),
                null, null, null
        );

        String response = mockMvc.perform(post("/api/transactions")
                        .header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.amount").value(25.50))
                .andReturn().getResponse().getContentAsString();

        String id = objectMapper.readTree(response).get("id").asText();

        mockMvc.perform(get("/api/transactions/" + id).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
    }

    /**
     * Verifies that one user cannot read another user's transaction.
     */
    @Test
    void anotherUserCannotAccessTransaction() throws Exception {
        String ownerToken = testUserFactory.createUserAndToken("owner-tx2@example.com");
        String otherToken = testUserFactory.createUserAndToken("other-tx2@example.com");

        TransactionRequest request = new TransactionRequest(
                UUID.randomUUID(), "income", new BigDecimal("1000.00"), "Paycheck", "bank", LocalDate.of(2026, 11, 2),
                null, null, null
        );

        String response = mockMvc.perform(post("/api/transactions")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        String id = objectMapper.readTree(response).get("id").asText();

        mockMvc.perform(get("/api/transactions/" + id).header("Authorization", "Bearer " + otherToken))
                .andExpect(status().isNotFound());
    }

    /**
     * Verifies that the monthly summary correctly totals income and expense for only the caller's transactions.
     */
    @Test
    void summaryTotalsOnlyCallersTransactions() throws Exception {
        String ownerToken = testUserFactory.createUserAndToken("owner-summary@example.com");
        String otherToken = testUserFactory.createUserAndToken("other-summary@example.com");

        createTransaction(ownerToken, "income", "500.00", LocalDate.of(2026, 11, 5));
        createTransaction(ownerToken, "expense", "200.00", LocalDate.of(2026, 11, 10));
        createTransaction(otherToken, "income", "999.00", LocalDate.of(2026, 11, 5));

        mockMvc.perform(get("/api/summary").param("month", "2026-11")
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.income").value(500.00))
                .andExpect(jsonPath("$.expense").value(200.00))
                .andExpect(jsonPath("$.total").value(300.00));
    }

    private void createTransaction(String token, String type, String amount, LocalDate date) throws Exception {
        TransactionRequest request = new TransactionRequest(UUID.randomUUID(), type, new BigDecimal(amount), "n", "cash", date, null, null, null);
        mockMvc.perform(post("/api/transactions")
                        .header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated());
    }
}
