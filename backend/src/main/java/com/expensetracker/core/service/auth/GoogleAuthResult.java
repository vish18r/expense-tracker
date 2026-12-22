package com.expensetracker.core.service.auth;

public record GoogleAuthResult(Status status, String token) {
    public enum Status { NOT_CONFIGURED, INVALID, NOT_FOUND, BLOCKED, SUCCESS }

    public static GoogleAuthResult failure(Status status) {
        return new GoogleAuthResult(status, null);
    }
    public static GoogleAuthResult success(String token) {
        return new GoogleAuthResult(Status.SUCCESS, token);
    }
}
