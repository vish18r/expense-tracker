package com.expensetracker.user;


import com.expensetracker.api.rest.user.UserReminderController;
import com.expensetracker.api.rest.user.dto.UpdateReminderRequest;
import com.expensetracker.api.rest.user.dto.VerifyReminderEmailRequest;
import com.expensetracker.domain.entity.auth.OtpCodeEntity;
import com.expensetracker.domain.repository.auth.OtpCodeRepository;
import com.expensetracker.support.TestUserFactory;
import com.fasterxml.jackson.databind.ObjectMapper;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Integration tests for {@link UserReminderController} covering the reminder-email
 * ownership-verification flow and the rule that emailReminder can't be turned on until
 * that address is verified.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ReminderSettingsIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private TestUserFactory testUserFactory;

    @Autowired
    private OtpCodeRepository otpCodeRepository;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    /**
     * Verifies that turning emailReminder on is rejected before the reminder email is verified.
     */
    @Test
    void emailReminderCannotBeEnabledWithoutVerifiedAddress() throws Exception {
        String token = testUserFactory.createUserAndToken("reminder-unverified@example.com");

        mockMvc.perform(put("/api/me/reminder")
                        .header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(new UpdateReminderRequest(true, "18:00"))))
                .andExpect(status().isBadRequest());
    }

    /**
     * Verifies that submitting a wrong code for a candidate reminder email is rejected.
     */
    @Test
    void wrongCodeIsRejected() throws Exception {
        String token = testUserFactory.createUserAndToken("reminder-wrongcode@example.com");
        String reminderEmail = "reminder-target-1@example.com";

        otpCodeRepository.save(OtpCodeEntity.builder().email(reminderEmail).codeHash(passwordEncoder.encode("123456")).expiresAt(Instant.now().plus(5, ChronoUnit.MINUTES)).build());

        mockMvc.perform(post("/api/me/reminder-email/verify")
                        .header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(new VerifyReminderEmailRequest(reminderEmail, "000000"))))
                .andExpect(status().isBadRequest());
    }

    /**
     * Verifies the full flow: a correct code verifies the address, after which emailReminder
     * can be turned on, and the settings response reflects the verified address.
     */
    @Test
    void correctCodeVerifiesAddressAndThenReminderCanBeEnabled() throws Exception {
        String token = testUserFactory.createUserAndToken("reminder-happy@example.com");
        String reminderEmail = "reminder-target-2@example.com";

        otpCodeRepository.save(OtpCodeEntity.builder().email(reminderEmail).codeHash(passwordEncoder.encode("654321")).expiresAt(Instant.now().plus(5, ChronoUnit.MINUTES)).build());

        mockMvc.perform(post("/api/me/reminder-email/verify")
                        .header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(new VerifyReminderEmailRequest(reminderEmail, "654321"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reminderEmailVerified").value(true))
                .andExpect(jsonPath("$.reminderEmail").value(reminderEmail));

        mockMvc.perform(put("/api/me/reminder")
                        .header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(new UpdateReminderRequest(true, "18:00"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.emailReminder").value(true));
    }

    /**
     * Verifies that verifying a different reminder-email address than the one already on file
     * turns emailReminder back off, requiring an explicit re-enable for the new address.
     */
    @Test
    void changingTheReminderAddressTurnsReminderOff() throws Exception {
        String token = testUserFactory.createUserAndToken("reminder-change@example.com");
        String firstEmail = "reminder-change-first@example.com";
        String secondEmail = "reminder-change-second@example.com";

        otpCodeRepository.save(OtpCodeEntity.builder().email(firstEmail).codeHash(passwordEncoder.encode("111111")).expiresAt(Instant.now().plus(5, ChronoUnit.MINUTES)).build());
        mockMvc.perform(post("/api/me/reminder-email/verify")
                        .header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(new VerifyReminderEmailRequest(firstEmail, "111111"))))
                .andExpect(status().isOk());

        mockMvc.perform(put("/api/me/reminder")
                        .header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(new UpdateReminderRequest(true, "18:00"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.emailReminder").value(true));

        otpCodeRepository.save(OtpCodeEntity.builder().email(secondEmail).codeHash(passwordEncoder.encode("222222")).expiresAt(Instant.now().plus(5, ChronoUnit.MINUTES)).build());
        mockMvc.perform(post("/api/me/reminder-email/verify")
                        .header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(new VerifyReminderEmailRequest(secondEmail, "222222"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.emailReminder").value(false))
                .andExpect(jsonPath("$.reminderEmail").value(secondEmail));
    }
}
