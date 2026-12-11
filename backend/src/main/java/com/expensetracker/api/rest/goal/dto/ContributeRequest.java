package com.expensetracker.api.rest.goal.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.math.BigDecimal;

public record ContributeRequest(
        @NotNull @Positive @DecimalMax("999999999999.99") BigDecimal amount
) {
}
