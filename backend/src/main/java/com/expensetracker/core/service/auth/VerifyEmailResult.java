package com.expensetracker.core.service.auth;

/**
 * Outcome of an email verification attempt.
 */
public record VerifyEmailResult(boolean success, String token, boolean isRateLimited) {

    /**
     * Builds a result representing a successful verification.
     *
     * @param token the issued JWT
     * @return a successful result carrying the token
     */
    public static VerifyEmailResult success(String token) {
        return new VerifyEmailResult(true, token, false);
    }

    /**
     * Builds a result representing a failed verification.
     *
     * @return a failed result with no token
     */
    public static VerifyEmailResult invalid() {
        return new VerifyEmailResult(false, null, false);
    }

    /**
     * Builds a result representing a verification request blocked by rate limiting.
     *
     * @return a rate-limited result
     */
    public static VerifyEmailResult rateLimited() {
        return new VerifyEmailResult(false, null, true);
    }
}
