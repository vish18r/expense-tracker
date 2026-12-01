package com.expensetracker.core.service.auth;

/**
 * Outcome of an OTP verification attempt.
 */
public record OtpVerifyResult(boolean success, String token, boolean isRateLimited) {

    /**
     * Builds a result representing a successful verification.
     *
     * @param token the issued JWT
     * @return a successful result carrying the token
     */
    public static OtpVerifyResult success(String token) {
        return new OtpVerifyResult(true, token, false);
    }

    /**
     * Builds a result representing a failed verification.
     *
     * @return a failed result with no token
     */
    public static OtpVerifyResult invalid() {
        return new OtpVerifyResult(false, null, false);
    }

    /**
     * Builds a result representing a verification request blocked by rate limiting.
     *
     * @return a rate-limited result
     */
    public static OtpVerifyResult rateLimited() {
        return new OtpVerifyResult(false, null, true);
    }
}
