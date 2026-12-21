package com.expensetracker.core.service.auth;

import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.repository.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.time.Instant;
import java.util.Map;

/**
 * Verifies Google ID tokens via Google's tokeninfo endpoint and signs the matching user in,
 * creating the account on first use. Disabled unless a web client ID is configured.
 */
@Service
public class GoogleAuthService {

    private static final Logger logger = LoggerFactory.getLogger(GoogleAuthService.class);
    private static final String TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo?id_token={t}";

    private final UserRepository userRepository;
    private final JwtService jwtService;
    private final String webClientId;
    private final RestClient restClient = RestClient.create();

    public GoogleAuthService(UserRepository userRepository,
                             JwtService jwtService,
                             @Value("${app.google.web-client-id:}") String webClientId) {
        this.userRepository = userRepository;
        this.jwtService = jwtService;
        this.webClientId = webClientId == null ? "" : webClientId.trim();
    }

    /**
     * Verifies the ID token and returns a JWT for the matching (or newly created) user.
     *
     * @param idToken the Google ID token
     * @return a not-configured, invalid, or success result
     */
    public GoogleAuthResult signIn(String idToken) {
        if (webClientId.isEmpty()) {
            return GoogleAuthResult.notConfigured();
        }

        Map<String, Object> claims;
        try {
            claims = restClient.get().uri(TOKENINFO_URL, idToken).retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
        } catch (Exception e) {
            logger.warn("Google token verification failed: {}", e.getClass().getSimpleName());
            return GoogleAuthResult.invalid();
        }
        if (claims == null || !isValid(claims)) {
            return GoogleAuthResult.invalid();
        }

        String email = String.valueOf(claims.get("email")).trim().toLowerCase();
        UserEntity user = userRepository.findByEmailIgnoreCase(email).orElse(null);
        if (user == null) {
            user = UserEntity.builder()
                    .email(email)
                    .firstName(asString(claims.get("given_name")))
                    .lastName(asString(claims.get("family_name")))
                    .verified(true)
                    .build();
            userRepository.save(user);
        } else if (!user.isVerified()) {
            // An unverified account may have been pre-registered by someone else with this email and their own
            // password; drop that password so only the verified Google owner can use the account.
            user.setPasswordHash(null);
            user.setVerified(true);
            userRepository.save(user);
        }
        return GoogleAuthResult.success(jwtService.generateToken(user.getEmail(),user.getSessionVersion()));
    }

    private boolean isValid(Map<String, Object> claims) {
        if (!webClientId.equals(claims.get("aud"))) {
            return false;
        }
        if (!"true".equals(String.valueOf(claims.get("email_verified")))) {
            return false;
        }
        Object email = claims.get("email");
        if (email == null || String.valueOf(email).isBlank()) {
            return false;
        }
        try {
            return Long.parseLong(String.valueOf(claims.get("exp"))) > Instant.now().getEpochSecond();
        } catch (NumberFormatException e) {
            return false;
        }
    }

    private static String asString(Object value) {
        return value == null ? null : String.valueOf(value);
    }
}
