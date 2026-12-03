package com.expensetracker.auth;


import com.expensetracker.api.rest.auth.AuthController;
import com.expensetracker.domain.entity.user.UserEntity;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.expensetracker.api.rest.auth.dto.SignupRequest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Integration tests for {@link AuthController#signup} covering first-time account creation,
 * duplicate-email rejection, and input validation.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SignupIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    private final ObjectMapper objectMapper = new ObjectMapper();

    /**
     * Verifies that a first-time signup with valid email and phone number succeeds.
     */
    @Test
    void firstTimeSignupSucceeds() throws Exception {
        mockMvc.perform(post("/api/auth/signup")
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(new SignupRequest("New", "UserEntity", "newuser@example.com", "9876543210"))))
                .andExpect(status().isOk());
    }

    /**
     * Verifies that signing up with an email that already has an account is rejected with 409.
     */
    @Test
    void duplicateSignupIsRejected() throws Exception {
        SignupRequest request = new SignupRequest("Dup", "UserEntity", "dup@example.com", "9876543210");

        mockMvc.perform(post("/api/auth/signup")
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/auth/signup")
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict());
    }

    /**
     * Verifies that an invalid phone number is rejected with 400.
     */
    @Test
    void invalidPhoneNumberIsRejected() throws Exception {
        mockMvc.perform(post("/api/auth/signup")
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(new SignupRequest("Bad", "Phone", "badphone@example.com", "abc"))))
                .andExpect(status().isBadRequest());
    }

    /**
     * Verifies that an invalid email is rejected with 400.
     */
    @Test
    void invalidEmailIsRejected() throws Exception {
        mockMvc.perform(post("/api/auth/signup")
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(new SignupRequest("Bad", "Email", "not-an-email", "9876543210"))))
                .andExpect(status().isBadRequest());
    }
}
