package com.expensetracker.common.util;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

/**
 * Computes a stable fingerprint for an imported SMS, used to detect an exact repeat import
 * without matching on date/amount/merchant alone (which two genuinely separate same-day
 * payments can share).
 */
public final class FingerprintUtil {

    private FingerprintUtil() {
    }

    /**
     * Computes the SHA-256 fingerprint of {@code sender + "|" + body + "|" + receivedAtEpochMillis},
     * hex-encoded. The same input always produces the same output.
     *
     * @param sender              the SMS sender
     * @param body                the exact SMS body text
     * @param receivedAtEpochMillis the SMS's received time, in epoch milliseconds
     * @return the hex-encoded SHA-256 fingerprint
     */
    public static String fingerprint(String sender, String body, long receivedAtEpochMillis) {
        String input = nullToEmpty(sender) + "|" + nullToEmpty(body) + "|" + receivedAtEpochMillis;
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(hash.length * 2);
            for (byte b : hash) {
                hex.append(String.format("%02x", b));
            }
            return hex.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 is not available on this JVM", e);
        }
    }

    private static String nullToEmpty(String value) {
        return value == null ? "" : value;
    }
}
