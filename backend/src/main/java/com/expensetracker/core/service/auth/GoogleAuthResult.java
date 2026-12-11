package com.expensetracker.core.service.auth;

/**
 * Outcome of a Google sign-in attempt.
 */
public record GoogleAuthResult(boolean isNotConfigured, boolean isInvalid, String token) {
    public static GoogleAuthResult notConfigured() { return new GoogleAuthResult(true, false, null); }
    public static GoogleAuthResult invalid() { return new GoogleAuthResult(false, true, null); }
    public static GoogleAuthResult success(String token) { return new GoogleAuthResult(false, false, token); }
}
