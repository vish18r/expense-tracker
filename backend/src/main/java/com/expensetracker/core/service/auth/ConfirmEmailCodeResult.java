package com.expensetracker.core.service.auth;

/**
 * Outcome of confirming a pre-registration email verification code.
 */
public record ConfirmEmailCodeResult(boolean success, boolean isRateLimited) {

    public static ConfirmEmailCodeResult ok() {
        return new ConfirmEmailCodeResult(true, false);
    }

    public static ConfirmEmailCodeResult invalid() {
        return new ConfirmEmailCodeResult(false, false);
    }

    public static ConfirmEmailCodeResult rateLimited() {
        return new ConfirmEmailCodeResult(false, true);
    }
}
