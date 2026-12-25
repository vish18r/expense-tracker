package com.expensetracker.core.service.auth;

/**
 * Outcome of a registration attempt. When the email was already confirmed via the
 * pre-registration verification-code flow, {@code token} carries an immediately usable JWT
 * and the account is created already verified.
 */
public record RegisterResult(boolean isAlreadyExists, boolean isRateLimited, String token, boolean isPhoneTaken) {

    /**
     * Builds a result representing a successful registration with its verification code sent.
     *
     * @return a successful, non-rate-limited result
     */
    public static RegisterResult created() {
        return new RegisterResult(false, false, null, false);
    }

    /**
     * Builds a result representing a successful registration whose email was already confirmed
     * beforehand, so the account is created verified and ready to use immediately.
     *
     * @param token the JWT issued for the new, already-verified account
     * @return a successful result carrying a usable token
     */
    public static RegisterResult createdVerified(String token) {
        return new RegisterResult(false, false, token, false);
    }

    /**
     * Builds a result representing a registration rejected because the email already has an account.
     *
     * @return an already-exists result
     */
    public static RegisterResult alreadyExists() {
        return new RegisterResult(true, false, null, false);
    }

    /**
     * Builds a result representing a registration rejected because the mobile number already has an account.
     *
     * @return a phone-already-exists result
     */
    public static RegisterResult phoneAlreadyExists() {
        return new RegisterResult(false, false, null, true);
    }

    /**
     * Builds a result representing a registration blocked by rate limiting.
     *
     * @return a rate-limited result
     */
    public static RegisterResult rateLimited() {
        return new RegisterResult(false, true, null, false);
    }
}
