package com.expensetracker.auth;

/**
 * Outcome of a registration attempt.
 */
public record RegisterResult(boolean isAlreadyExists, boolean isRateLimited) {

    /**
     * Builds a result representing a successful registration with its verification code sent.
     *
     * @return a successful, non-rate-limited result
     */
    public static RegisterResult created() {
        return new RegisterResult(false, false);
    }

    /**
     * Builds a result representing a registration rejected because the email already has an account.
     *
     * @return an already-exists result
     */
    public static RegisterResult alreadyExists() {
        return new RegisterResult(true, false);
    }

    /**
     * Builds a result representing a registration blocked by rate limiting.
     *
     * @return a rate-limited result
     */
    public static RegisterResult rateLimited() {
        return new RegisterResult(false, true);
    }
}
