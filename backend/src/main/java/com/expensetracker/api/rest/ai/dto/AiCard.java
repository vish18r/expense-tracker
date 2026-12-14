package com.expensetracker.api.rest.ai.dto;

import java.util.List;
import java.util.Map;

/** Structured data attached to an answer, e.g. type "categories", "comparison", "budgets", "recurring", "summary". */
public record AiCard(String type, String title, List<Map<String, Object>> rows) {
}
