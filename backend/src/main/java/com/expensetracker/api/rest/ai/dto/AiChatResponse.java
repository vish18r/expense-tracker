package com.expensetracker.api.rest.ai.dto;

import java.time.Instant;
import java.util.UUID;

/** One chat message; {@code role} is USER or ASSISTANT. */
public record AiChatResponse(UUID id, String role, String content, Instant createdAt) {
}
