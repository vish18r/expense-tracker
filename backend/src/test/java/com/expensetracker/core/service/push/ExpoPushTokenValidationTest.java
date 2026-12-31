package com.expensetracker.core.service.push;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class ExpoPushTokenValidationTest {

    @Test
    void acceptsBothExpoPrefixesWithinLength() {
        assertTrue(ExpoPushTokenService.isValidToken("ExponentPushToken[abc123]"));
        assertTrue(ExpoPushTokenService.isValidToken("ExpoPushToken[abc123]"));
        assertTrue(ExpoPushTokenService.isValidToken("ExponentPushToken[" + "x".repeat(236) + "]"));
    }

    @Test
    void rejectsOtherFormsAndOversizedTokens() {
        assertFalse(ExpoPushTokenService.isValidToken(null));
        assertFalse(ExpoPushTokenService.isValidToken(""));
        assertFalse(ExpoPushTokenService.isValidToken("fcm-device-token-123"));
        assertFalse(ExpoPushTokenService.isValidToken("expopushtoken[abc]"));
        assertFalse(ExpoPushTokenService.isValidToken(" ExponentPushToken[abc]"));
        assertFalse(ExpoPushTokenService.isValidToken("ExponentPushToken[" + "x".repeat(237) + "]"));
    }
}
