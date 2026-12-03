package com.expensetracker.core.service.account;

import com.expensetracker.api.rest.account.dto.TransferResponse;

/**
 * Outcome of creating a transfer between two of the user's accounts.
 */
public record TransferResult(TransferResponse transfer, boolean accountNotFound, boolean sameAccount) {

    public static TransferResult created(TransferResponse transfer) {
        return new TransferResult(transfer, false, false);
    }

    public static TransferResult rejectedAccountNotFound() {
        return new TransferResult(null, true, false);
    }

    public static TransferResult rejectedSameAccount() {
        return new TransferResult(null, false, true);
    }
}
