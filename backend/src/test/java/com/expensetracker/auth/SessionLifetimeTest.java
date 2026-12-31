package com.expensetracker.auth;

import com.expensetracker.core.service.auth.JwtService;
import com.expensetracker.support.TestUserFactory;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@ActiveProfiles("test")
@AutoConfigureMockMvc
class SessionLifetimeTest {
    @Autowired MockMvc http;
    @Autowired TestUserFactory accounts;
    @Autowired JwtService jwt;
    @org.springframework.beans.factory.annotation.Value("${app.jwt.secret}") String testKey;

    @Test void issuedLifetimeIsExactly365Days() {
        var secret = UUID.randomUUID().toString();
        var issuer = new JwtService(secret, 525600);
        var claims = Jwts.parser().verifyWith(Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8)))
                .build().parseSignedClaims(issuer.generateToken("test")).getPayload();
        assertEquals(Duration.ofDays(365), Duration.between(claims.getIssuedAt().toInstant(),
                claims.getExpiration().toInstant()));
    }

    @Test void permissionDenialKeepsSessionWhileExpiredAndRevokedTokensRequireLogin() throws Exception {
        String identity="session-test@example.invalid";
        String valid=accounts.createUserAndToken(identity);
        http.perform(get("/api/admin/users").header("Authorization","Bearer "+valid))
                .andExpect(status().isForbidden());
        http.perform(get("/api/auth/me").header("Authorization","Bearer "+valid))
                .andExpect(status().isOk());
        for (String rejected : new String[]{new JwtService(testKey,-1).generateToken(identity),
                jwt.generateToken(identity,42)}) {
            http.perform(get("/api/auth/me").header("Authorization","Bearer "+rejected))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.sessionInvalid").value(true));
        }
    }
}
