package com.expensetracker.api.rest.ai.dto;

/** One short rule-based insight. {@code detail} is optional extra context (e.g. the recurring payment). */
public record InsightCard(String key, String kind, String text, String detail) {
}
