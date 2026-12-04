package com.expensetracker.auth;


import com.expensetracker.api.rest.auth.AuthController;
import com.expensetracker.domain.entity.auth.OtpCodeEntity;
import com.expensetracker.domain.repository.auth.OtpCodeRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.expensetracker.api.rest.auth.dto.RequestOtpRequest;
import com.expensetracker.api.rest.auth.dto.VerifyOtpRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Integration tests for the email OTP request/verify flow exposed by {@link com.expensetracker.auth.AuthController}.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class OtpFlowIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private OtpCodeRepository otpCodeRepository;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    /**
     * Clears persisted OTP codes before each test so tests don't interfere with each other.
     */
    @BeforeEach
    void cleanUp() {
        otpCodeRepository.deleteAll();
    }

    /**
     * Verifies that submitting the correct, unexpired, unused code returns a JWT.
     */
    @Test
    void correctCodeSucceeds() throws Exception {
        String email = "correct@example.com";
        OtpCodeEntity otp = OtpCodeEntity.builder().email(email).codeHash(passwordEncoder.encode("123456")).expiresAt(Instant.now().plus(5, ChronoUnit.MINUTES)).build();
        otpCodeRepository.save(otp);

        mockMvc.perform(post("/api/auth/verify-otp")
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(new VerifyOtpRequest(email, "123456"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").exists());
    }

    /**
     * Verifies that submitting an incorrect code is rejected with 401.
     */
    @Test
    void wrongCodeFails() throws Exception {
        String email = "wrong@example.com";
        OtpCodeEntity otp = OtpCodeEntity.builder().email(email).codeHash(passwordEncoder.encode("123456")).expiresAt(Instant.now().plus(5, ChronoUnit.MINUTES)).build();
        otpCodeRepository.save(otp);

        mockMvc.perform(post("/api/auth/verify-otp")
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(new VerifyOtpRequest(email, "999999"))))
                .andExpect(status().isUnauthorized());
    }

    /**
     * Verifies that submitting a code whose expiry time has passed is rejected with 401.
     */
    @Test
    void expiredCodeFails() throws Exception {
        String email = "expired@example.com";
        OtpCodeEntity otp = OtpCodeEntity.builder().email(email).codeHash(passwordEncoder.encode("123456")).expiresAt(Instant.now().minus(1, ChronoUnit.MINUTES)).build();
        otpCodeRepository.save(otp);

        mockMvc.perform(post("/api/auth/verify-otp")
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(new VerifyOtpRequest(email, "123456"))))
                .andExpect(status().isUnauthorized());
    }

    /**
     * Verifies that submitting a code already marked used is rejected with 401.
     */
    @Test
    void reusedCodeFails() throws Exception {
        String email = "reused@example.com";
        OtpCodeEntity otp = OtpCodeEntity.builder().email(email).codeHash(passwordEncoder.encode("123456")).expiresAt(Instant.now().plus(5, ChronoUnit.MINUTES)).build();
        otp.setUsed(true);
        otpCodeRepository.save(otp);

        mockMvc.perform(post("/api/auth/verify-otp")
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(new VerifyOtpRequest(email, "123456"))))
                .andExpect(status().isUnauthorized());
    }

    /**
     * Verifies that requests beyond the per-email rate limit are rejected with 429.
     */
    @Test
    void tooManyRequestsAreBlocked() throws Exception {
        String email = "ratelimited@example.com";

        for (int i = 0; i < 3; i++) {
            mockMvc.perform(post("/api/auth/request-otp")
                            .contentType("application/json")
                            .content(objectMapper.writeValueAsString(new RequestOtpRequest(email))))
                    .andExpect(status().isOk());
        }

        mockMvc.perform(post("/api/auth/request-otp")
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(new RequestOtpRequest(email))))
                .andExpect(status().isTooManyRequests());
    }

    /**
     * Verifies that verify-otp calls beyond the per-email rate limit are rejected with 429,
     * independent of the per-code attempt limit.
     */
    @Test
    void tooManyVerifyAttemptsAreBlocked() throws Exception {
        String email = "verify-ratelimited@example.com";

        for (int i = 0; i < 10; i++) {
            OtpCodeEntity otp = OtpCodeEntity.builder().email(email).codeHash(passwordEncoder.encode("123456")).expiresAt(Instant.now().plus(5, ChronoUnit.MINUTES)).build();
            otpCodeRepository.save(otp);

            mockMvc.perform(post("/api/auth/verify-otp")
                            .contentType("application/json")
                            .content(objectMapper.writeValueAsString(new VerifyOtpRequest(email, "999999"))))
                    .andExpect(status().isUnauthorized());
        }

        mockMvc.perform(post("/api/auth/verify-otp")
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(new VerifyOtpRequest(email, "999999"))))
                .andExpect(status().isTooManyRequests());
    }
}
