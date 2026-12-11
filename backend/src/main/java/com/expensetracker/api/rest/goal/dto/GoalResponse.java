package com.expensetracker.api.rest.goal.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record GoalResponse(
        UUID id,
        String name,
        String icon,
        BigDecimal targetAmount,
        BigDecimal savedAmount,
        LocalDate targetDate,
        Instant createdAt
) {
}
