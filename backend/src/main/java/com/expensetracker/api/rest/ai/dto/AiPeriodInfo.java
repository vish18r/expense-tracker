package com.expensetracker.api.rest.ai.dto;

import java.time.LocalDate;

/** The period an answer covers. {@code from}/{@code to} are null for "all time". */
public record AiPeriodInfo(String label, LocalDate from, LocalDate to) {
}
