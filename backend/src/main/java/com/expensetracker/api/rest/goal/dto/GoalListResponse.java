package com.expensetracker.api.rest.goal.dto;

import java.math.BigDecimal;
import java.util.List;

/** All goals plus overall progress; {@code percent} is an integer 0-100 (0 when there is no target). */
public record GoalListResponse(
        List<GoalResponse> goals,
        BigDecimal totalSaved,
        BigDecimal totalTarget,
        int percent
) {
}
