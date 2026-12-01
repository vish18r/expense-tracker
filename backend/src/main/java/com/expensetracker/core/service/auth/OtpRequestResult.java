package com.expensetracker.core.service.auth;

/**
 * Outcome of an OTP request attempt.
 */
public record OtpRequestResult(boolean isRateLimited) {

    /**
     * Builds a result representing a successfully sent OTP.
     *
     * @return a non-rate-limited result
     */
    public static OtpRequestResult sent() {
        return new OtpRequestResult(false);
    }

    /**
     * Builds a result representing a request blocked by rate limiting.
     *
     * @return a rate-limited result
     */
    public static OtpRequestResult rateLimited() {
        return new OtpRequestResult(true);
    }
}
