package com.expensetracker.common.util;

import java.util.Locale;
import org.springframework.context.MessageSource;
import org.springframework.stereotype.Component;

/**
 * Resolves user-facing response messages from {@code messages.properties} by key.
 */
@Component
public class MessageUtil {

    private final MessageSource messageSource;

    public MessageUtil(MessageSource messageSource) {
        this.messageSource = messageSource;
    }

    /**
     * Returns the message for the given key.
     *
     * @param key the message key defined in messages.properties
     * @return the resolved message text
     */
    public String get(String key) {
        return messageSource.getMessage(key, null, Locale.ENGLISH);
    }
}
