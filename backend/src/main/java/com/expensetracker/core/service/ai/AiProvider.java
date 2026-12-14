package com.expensetracker.core.service.ai;

import java.util.UUID;

/**
 * Produces the assistant's reply to a chat message. The rule-based implementation answers from
 * the user's own data; a language-model implementation can replace it by providing this bean.
 */
public interface AiProvider {

    AiReply respond(UUID userId, String message);

    default String reply(UUID userId, String message) {
        return respond(userId, message).text();
    }
}
