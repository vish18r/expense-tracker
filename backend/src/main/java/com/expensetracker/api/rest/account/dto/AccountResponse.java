package com.expensetracker.api.rest.account.dto;

import com.expensetracker.domain.entity.account.Account;

import java.math.BigDecimal;
import java.util.UUID;

public record AccountResponse(UUID id, String name, BigDecimal openingBalance, BigDecimal balance) {

    public static AccountResponse from(Account account, BigDecimal balance) {
        return new AccountResponse(account.getId(), account.getName(), account.getOpeningBalance(), balance);
    }
}
