package com.expensetracker.common.exception;

import org.springframework.http.HttpStatus;

/**
 * A deletion request that was refused or failed. Always carries a short message that is safe to show to the
 * user (no personal data) and is returned as {@code {"message": ...}} with the given status.
 */
public class AccountDeletionException extends RuntimeException {

    private final HttpStatus status;

    public AccountDeletionException(HttpStatus status, String message) {
        super(message);
        this.status = status;
    }

    public HttpStatus status() {
        return status;
    }
}
