package com.expensetracker.core.service.auth;

/**
 * Outcome of a login attempt.
 */
public record LoginResult(boolean success, String token, boolean isUnverified, boolean isRateLimited) {

    /**
     * Builds a result representing a successful login.
     *
     * @param token the issued JWT
     * @return a successful result carrying the token
     */
    public static LoginResult success(String token) {
        return new LoginResult(true, token, false, false);
    }

    /**
     * Builds a result representing invalid credentials (unknown identifier or wrong password).
     *
     * @return a failed, non-unverified result
     */
    public static LoginResult invalidCredentials() {
        return new LoginResult(false, null, false, false);
    }

    /**
     * Builds a result representing a login rejected because the account is not yet verified.
     *
     * @return a failed, unverified result
     */
    public static LoginResult unverified() {
        return new LoginResult(false, null, true, false);
    }

    /**
     * Builds a result representing a login attempt blocked by rate limiting.
     *
     * @return a rate-limited result
     */
    public static LoginResult rateLimited() {
        return new LoginResult(false, null, false, true);
    }
}
