package com.expensetracker.core.service.ai;

import com.expensetracker.api.rest.ai.dto.AiChatResponse;
import com.expensetracker.api.rest.ai.dto.AiPeriodInfo;
import com.expensetracker.domain.entity.ai.AiMessageEntity;
import com.expensetracker.domain.repository.ai.AiMessageRepository;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

/** Stores the chat transcript and delegates answering to the configured {@link AiProvider}. */
@Service
public class AiService {

    private static final int MAX_HISTORY = 100;

    private final AiMessageRepository aiMessageRepository;
    private final AiProvider aiProvider;

    public AiService(AiMessageRepository aiMessageRepository, AiProvider aiProvider) {
        this.aiMessageRepository = aiMessageRepository;
        this.aiProvider = aiProvider;
    }

    /** Saves the user's message, produces and saves the assistant's reply, and returns the reply. */
    public AiChatResponse chat(UUID userId, String message) {
        String text = message.trim();
        aiMessageRepository.save(AiMessageEntity.builder()
                .userId(userId).role(AiMessageEntity.Role.USER).content(text).build());
        AiReply reply = aiProvider.respond(userId, text);
        AiMessageEntity saved = aiMessageRepository.save(AiMessageEntity.builder()
                .userId(userId).role(AiMessageEntity.Role.ASSISTANT).content(reply.text()).build());
        AiPeriodInfo period = reply.period() == null ? null : new AiPeriodInfo(reply.period().label(),
                reply.period().allTime() ? null : reply.period().from(),
                reply.period().allTime() ? null : reply.period().to());
        return new AiChatResponse(saved.getId(), saved.getRole().name(), reply.text(), saved.getCreatedAt(),
                reply.text(), reply.cards() == null || reply.cards().isEmpty() ? null : reply.cards(),
                reply.suggestions(), reply.intent() == null ? null : reply.intent().name(), period,
                reply.type().name());
    }

    /** The most recent {@code limit} messages, oldest first. */
    public List<AiChatResponse> history(UUID userId, int limit) {
        int bounded = Math.min(Math.max(limit, 1), MAX_HISTORY);
        List<AiMessageEntity> newestFirst = new ArrayList<>(
                aiMessageRepository.findByUserIdOrderByCreatedAtDesc(userId, PageRequest.of(0, bounded)));
        Collections.reverse(newestFirst);
        return newestFirst.stream().map(this::toResponse).toList();
    }

    private AiChatResponse toResponse(AiMessageEntity m) {
        return new AiChatResponse(m.getId(), m.getRole().name(), m.getContent(), m.getCreatedAt());
    }
}
