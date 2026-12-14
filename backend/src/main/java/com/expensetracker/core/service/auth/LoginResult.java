package com.expensetracker.core.service.auth;

/**
 * Outcome of a password login attempt.
 *
 * @param success            true when the credentials were accepted
 * @param token              the JWT on success, otherwise null
 * @param isUnverified       the password was right but the email is not verified yet
 * @param isRateLimited      too many attempts for this identifier or address
 * @param isLocked           the account is temporarily locked after repeated wrong passwords
 * @param isDisabled         the account was disabled by an administrator
 * @param mustChangePassword the user must set a new password before anything else (success only)
 * @param role               the account's role name (success only)
 */
public record LoginResult(boolean success, String token, boolean isUnverified, boolean isRateLimited,
                          boolean isLocked, boolean isDisabled, boolean mustChangePassword, String role) {

    public static LoginResult success(String token) {
        return new LoginResult(true, token, false, false, false, false, false, null);
    }

    public static LoginResult success(String token, boolean mustChangePassword, String role) {
        return new LoginResult(true, token, false, false, false, false, mustChangePassword, role);
    }

    public static LoginResult invalidCredentials() {
        return new LoginResult(false, null, false, false, false, false, false, null);
    }

    public static LoginResult unverified() {
        return new LoginResult(false, null, true, false, false, false, false, null);
    }

    public static LoginResult rateLimited() {
        return new LoginResult(false, null, false, true, false, false, false, null);
    }

    public static LoginResult locked() {
        return new LoginResult(false, null, false, false, true, false, false, null);
    }

    public static LoginResult disabled() {
        return new LoginResult(false, null, false, false, false, true, false, null);
    }
}
