package com.expensetracker.admin;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.expensetracker.core.service.audit.AuditService;
import com.expensetracker.domain.entity.audit.AuditLogEntity;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.entity.user.UserRole;
import com.expensetracker.domain.repository.user.UserRepository;
import com.expensetracker.support.RoleUserFactory;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** Login rules: phone or email, lockout, rate limiting, disabled accounts, forced password change, audit. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = "spring.datasource.url=jdbc:h2:mem:loginsec;DB_CLOSE_DELAY=-1")
class LoginSecurityIntegrationTest {

    private static final String GOOD_PASSWORD = "Good-Password-123";

    @Autowired
    private MockMvc mvc;

    @Autowired
    private RoleUserFactory users;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private AuditService auditService;

    private final AtomicInteger fakeIp = new AtomicInteger(1);

    /** Each call comes from its own address, so the per-address limit does not interfere with other checks. */
    private ResultActions login(String identifier, String password) throws Exception {
        return loginFrom("10.1." + (fakeIp.getAndIncrement() / 250) + "." + (fakeIp.get() % 250), identifier, password);
    }

    private ResultActions loginFrom(String ip, String identifier, String password) throws Exception {
        return mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .header("X-Forwarded-For", ip)
                .content("{\"identifier\":\"" + identifier + "\",\"password\":\"" + password + "\"}"));
    }

    @Test
    void loginAcceptsEmailOrPhoneNumber() throws Exception {
        users.create("login-both@example.test", "9100000001", UserRole.STAFF, GOOD_PASSWORD, false);
        login("login-both@example.test", GOOD_PASSWORD).andExpect(status().isOk()).andExpect(jsonPath("$.token").exists());
        login("9100000001", GOOD_PASSWORD).andExpect(status().isOk()).andExpect(jsonPath("$.token").exists());
    }

    @Test
    void fiveWrongPasswordsLockTheAccountForFifteenMinutes() throws Exception {
        UserEntity user = users.create("lock-me@example.test", "9100000002", UserRole.STAFF, GOOD_PASSWORD, false);
        for (int i = 0; i < 4; i++) {
            login("lock-me@example.test", "Wrong-Password-1").andExpect(status().isUnauthorized());
        }
        login("lock-me@example.test", "Wrong-Password-1").andExpect(status().isLocked());
        // Even the correct password is refused while locked.
        login("lock-me@example.test", GOOD_PASSWORD).andExpect(status().isLocked());

        UserEntity locked = userRepository.findById(user.getId()).orElseThrow();
        assertTrue(locked.getLockedUntil().isAfter(Instant.now().plus(14, ChronoUnit.MINUTES)));
        assertTrue(locked.getLockedUntil().isBefore(Instant.now().plus(16, ChronoUnit.MINUTES)));

        // Once the lock has expired the correct password works again and the counters reset.
        locked.setLockedUntil(Instant.now().minusSeconds(1));
        userRepository.save(locked);
        login("lock-me@example.test", GOOD_PASSWORD).andExpect(status().isOk());
        UserEntity after = userRepository.findById(user.getId()).orElseThrow();
        assertEquals(0, after.getFailedLoginAttempts());
        assertEquals(null, after.getLockedUntil());
    }

    @Test
    void aSuccessfulLoginResetsTheWrongPasswordCounter() throws Exception {
        UserEntity user = users.create("reset-count@example.test", null, UserRole.STAFF, GOOD_PASSWORD, false);
        for (int i = 0; i < 3; i++) {
            login("reset-count@example.test", "Wrong-Password-1").andExpect(status().isUnauthorized());
        }
        login("reset-count@example.test", GOOD_PASSWORD).andExpect(status().isOk());
        assertEquals(0, userRepository.findById(user.getId()).orElseThrow().getFailedLoginAttempts());
        // Three more wrong ones do not lock it (the counter started again from zero).
        for (int i = 0; i < 3; i++) {
            login("reset-count@example.test", "Wrong-Password-1").andExpect(status().isUnauthorized());
        }
    }

    @Test
    void loginAttemptsAreRateLimited() throws Exception {
        for (int i = 0; i < 10; i++) {
            login("rate-limited@example.test", "Whatever-123").andExpect(status().isUnauthorized());
        }
        login("rate-limited@example.test", "Whatever-123").andExpect(status().isTooManyRequests());
    }

    @Test
    void loginAttemptsFromOneAddressAreRateLimited() throws Exception {
        for (int i = 0; i < 30; i++) {
            loginFrom("203.0.113.9", "nobody-" + i + "@example.test", "Whatever-123").andExpect(status().isUnauthorized());
        }
        loginFrom("203.0.113.9", "nobody-x@example.test", "Whatever-123").andExpect(status().isTooManyRequests());
    }

    @Test
    void aDisabledAccountCannotLogIn() throws Exception {
        UserEntity user = users.create("disabled-login@example.test", null, UserRole.STAFF, GOOD_PASSWORD, false);
        user.setEnabled(false);
        userRepository.save(user);
        login("disabled-login@example.test", GOOD_PASSWORD).andExpect(status().isForbidden());
    }

    @Test
    void firstLoginForcesAPasswordChange() throws Exception {
        users.create("must-change@example.test", null, UserRole.STAFF, "Temp-Password-123", true);
        String body = login("must-change@example.test", "Temp-Password-123").andExpect(status().isOk())
                .andExpect(jsonPath("$.mustChangePassword").value(true))
                .andExpect(jsonPath("$.role").value("STAFF"))
                .andReturn().getResponse().getContentAsString();
        String token = body.replaceAll(".*\"token\":\"([^\"]+)\".*", "$1");

        // Weak, wrong-current and unchanged passwords are refused.
        change(token, "Temp-Password-123", "short1").andExpect(status().isBadRequest());
        change(token, "Temp-Password-123", "onlyletterspassword").andExpect(status().isBadRequest());
        change(token, "Not-The-Current-1", "Brand-New-Password-1").andExpect(status().isUnauthorized());
        change(token, "Temp-Password-123", "Temp-Password-123").andExpect(status().isBadRequest());

        change(token, "Temp-Password-123", "Brand-New-Password-1").andExpect(status().isOk());
        login("must-change@example.test", "Temp-Password-123").andExpect(status().isUnauthorized());
        login("must-change@example.test", "Brand-New-Password-1").andExpect(status().isOk())
                .andExpect(jsonPath("$.mustChangePassword").value(false));
    }

    @Test
    void loginFailuresAreAuditedWithoutPasswords() throws Exception {
        users.create("audit-fail@example.test", null, UserRole.STAFF, GOOD_PASSWORD, false);
        login("audit-fail@example.test", "Secret-Attempt-999").andExpect(status().isUnauthorized());
        var entries = auditService.list(PageRequest.of(0, 200)).getContent();
        assertTrue(entries.stream().anyMatch(e -> "LOGIN_FAILED".equals(e.getAction())));
        for (AuditLogEntity e : entries) {
            assertFalse(String.valueOf(e.getDetail()).contains("Secret-Attempt-999"));
            assertFalse(String.valueOf(e.getDetail()).contains("audit-fail@example.test"));
        }
    }

    private ResultActions change(String token, String current, String next) throws Exception {
        return mvc.perform(post("/api/auth/change-password").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"currentPassword\":\"" + current + "\",\"newPassword\":\"" + next + "\"}"));
    }
}
