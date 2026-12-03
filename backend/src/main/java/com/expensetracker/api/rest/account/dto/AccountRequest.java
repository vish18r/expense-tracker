package com.expensetracker.api.rest.account.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record AccountRequest(@NotBlank String name, @NotNull BigDecimal openingBalance) {
}
