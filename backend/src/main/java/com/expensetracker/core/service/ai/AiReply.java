package com.expensetracker.core.service.ai;

import com.expensetracker.api.rest.ai.dto.AiCard;
import com.expensetracker.api.rest.ai.dto.ReplyType;
import java.util.List;

/** The assistant's reply before it is stored and shaped into the HTTP response. */
public record AiReply(ReplyType type, String text, List<AiCard> cards, List<String> suggestions,
                      AiIntent intent, AiPeriod period) {

    public static AiReply of(ReplyType type, String text, List<String> suggestions, AiIntent intent) {
        return new AiReply(type, text, List.of(), suggestions, intent, null);
    }
}
