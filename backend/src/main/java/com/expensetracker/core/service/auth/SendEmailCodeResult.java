package com.expensetracker.core.service.auth;

/**
 * Outcome of a request to email a verification code to an address, before registration.
 */
public record SendEmailCodeResult(boolean isAlreadyExists, boolean isRateLimited) {

    public static SendEmailCodeResult sent() {
        return new SendEmailCodeResult(false, false);
    }

    public static SendEmailCodeResult alreadyExists() {
        return new SendEmailCodeResult(true, false);
    }

    public static SendEmailCodeResult rateLimited() {
        return new SendEmailCodeResult(false, true);
    }
}
