package com.expensetracker.core.service.auth;

/**
 * Outcome of a signup attempt.
 */
public record SignupResult(boolean isAlreadyExists, boolean isRateLimited) {

    /**
     * Builds a result representing a successful signup with its OTP sent.
     *
     * @return a successful, non-rate-limited result
     */
    public static SignupResult created() {
        return new SignupResult(false, false);
    }

    /**
     * Builds a result representing a signup rejected because the email already has an account.
     *
     * @return an already-exists result
     */
    public static SignupResult alreadyExists() {
        return new SignupResult(true, false);
    }

    /**
     * Builds a result representing a signup whose OTP send was blocked by rate limiting.
     *
     * @return a rate-limited result
     */
    public static SignupResult rateLimited() {
        return new SignupResult(false, true);
    }
}
