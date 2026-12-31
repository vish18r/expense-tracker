package com.expensetracker.core.service.push;

import com.expensetracker.domain.entity.push.ExpoPushTokenEntity;
import com.expensetracker.domain.repository.push.ExpoPushTokenRepository;
import java.time.Instant;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** Registers an Expo push token against a user, after checking that it looks like an Expo token. */
@Service
public class ExpoPushTokenService {

    static final int MAX_TOKEN_LENGTH = 255;
    private static final String[] VALID_PREFIXES = {"ExponentPushToken[", "ExpoPushToken["};

    private final ExpoPushTokenRepository expoPushTokenRepository;

    public ExpoPushTokenService(ExpoPushTokenRepository expoPushTokenRepository) {
        this.expoPushTokenRepository = expoPushTokenRepository;
    }

    /** @return true if the token starts with an Expo token prefix and is at most 255 characters. */
    public static boolean isValidToken(String token) {
        if (token == null || token.length() > MAX_TOKEN_LENGTH) {
            return false;
        }
        for (String prefix : VALID_PREFIXES) {
            if (token.startsWith(prefix)) {
                return true;
            }
        }
        return false;
    }

    /**
     * Upserts the token by its value and assigns it to the given user. Rejects malformed tokens with 400.
     */
    @Transactional
    public void register(UUID userId, String token) {
        if (!isValidToken(token)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid Expo push token");
        }
        Instant now = Instant.now();
        ExpoPushTokenEntity entity = expoPushTokenRepository.findByToken(token)
                .orElseGet(() -> ExpoPushTokenEntity.builder().token(token).build());
        entity.setUserId(userId);
        entity.setUpdatedAt(now);
        expoPushTokenRepository.save(entity);
    }
}
