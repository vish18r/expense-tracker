package com.expensetracker.api.rest.ai.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * One chat message; {@code role} is USER or ASSISTANT. {@code content} always equals {@code text}
 * (kept so older app versions keep working). The remaining fields are only set on a fresh reply.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record AiChatResponse(UUID id, String role, String content, Instant createdAt,
                             String text, List<AiCard> cards, List<String> suggestions,
                             String intent, AiPeriodInfo period, String replyType) {

    /** A stored message (history): text only. */
    public AiChatResponse(UUID id, String role, String content, Instant createdAt) {
        this(id, role, content, createdAt, content, null, null, null, null, null);
    }
}
