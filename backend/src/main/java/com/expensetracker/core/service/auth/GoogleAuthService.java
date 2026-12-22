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
 * without registering new accounts. Disabled unless a web client ID is configured.
 */
@Service
public class GoogleAuthService {

    private static final Logger logger = LoggerFactory.getLogger(GoogleAuthService.class);
    private static final String TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo?id_token={t}";

    private final UserRepository userRepository;
    private final JwtService jwtService;
    private final String webClientId;
    private final RestClient restClient;

    public GoogleAuthService(RestClient.Builder builder, UserRepository userRepository,
                             JwtService jwtService,
                             @Value("${app.google.web-client-id:}") String webClientId) {
        this.restClient = builder.build();
        this.userRepository = userRepository;
        this.jwtService = jwtService;
        this.webClientId = webClientId == null ? "" : webClientId.trim();
    }

    /**
     * Verifies the ID token and returns a JWT for the registered user.
     *
     * @param idToken the Google ID token
     * @return the sign-in outcome
     */
    public GoogleAuthResult signIn(String idToken) {
        if (webClientId.isEmpty()) {
            return GoogleAuthResult.failure(GoogleAuthResult.Status.NOT_CONFIGURED);
        }

        Map<String, Object> claims;
        try {
            claims = restClient.get().uri(TOKENINFO_URL, idToken).retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
        } catch (Exception e) {
            logger.warn("Google token verification failed: {}", e.getClass().getSimpleName());
            return GoogleAuthResult.failure(GoogleAuthResult.Status.INVALID);
        }
        if (claims == null || !isValid(claims)) {
            return GoogleAuthResult.failure(GoogleAuthResult.Status.INVALID);
        }

        String email = String.valueOf(claims.get("email")).trim().toLowerCase(java.util.Locale.ROOT);
        UserEntity user = userRepository.findByEmailIgnoreCase(email).orElse(null);
        if (user == null) {
            return GoogleAuthResult.failure(GoogleAuthResult.Status.NOT_FOUND);
        }
        Instant now = Instant.now();
        if (!user.isEnabled() || !user.isVerified() || user.isMustChangePassword()
                || (user.getLockedUntil() != null && user.getLockedUntil().isAfter(now))) {
            return GoogleAuthResult.failure(GoogleAuthResult.Status.BLOCKED);
        }
        user.setLastLoginAt(now);
        userRepository.save(user);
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
}
