package com.expensetracker.core.service.push;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

/**
 * Sends Expo push messages via the Expo push API. Disabled unless {@code app.expo-push.enabled=true}.
 * Never throws to the caller and logs counts only (never tokens or user data).
 */
@Service
public class ExpoPushService {

    private static final Logger log = LoggerFactory.getLogger(ExpoPushService.class);
    static final String EXPO_SEND_URL = "https://exp.host/--/api/v2/push/send";
    static final int BATCH_SIZE = 100;

    private final RestTemplate restTemplate = new RestTemplate(com.expensetracker.config.HttpDeadlines.requests());
    private final boolean enabled;

    public ExpoPushService(@Value("${app.expo-push.enabled:false}") boolean enabled) {
        this.enabled = enabled;
    }

    public boolean isEnabled() {
        return enabled;
    }

    /**
     * Sends one message per token, in batches of {@link #BATCH_SIZE}. Runs off the request thread.
     * Does nothing when disabled.
     */
    @Async
    public void send(List<String> tokens, String title, String body, Map<String, Object> data) {
        if (!enabled || tokens == null || tokens.isEmpty()) {
            log.debug("Expo push disabled or no tokens; nothing sent.");
            return;
        }
        List<Map<String, Object>> messages = new ArrayList<>(tokens.size());
        for (String token : tokens) {
            Map<String, Object> message = new LinkedHashMap<>();
            message.put("to", token);
            message.put("title", title);
            message.put("body", body);
            message.put("sound", "default");
            message.put("data", data);
            messages.add(message);
        }
        int sent = 0;
        int failed = 0;
        for (List<Map<String, Object>> batch : batches(messages)) {
            try {
                HttpHeaders headers = new HttpHeaders();
                headers.setContentType(MediaType.APPLICATION_JSON);
                restTemplate.postForEntity(EXPO_SEND_URL, new HttpEntity<>(batch, headers), String.class);
                sent += batch.size();
            } catch (Exception e) {
                failed += batch.size();
                log.warn("Expo push batch failed: {}", e.getClass().getSimpleName());
            }
        }
        log.info("Expo push finished: queued={}, failed={}", sent, failed);
    }

    /** Splits messages into consecutive batches of at most {@link #BATCH_SIZE}. */
    static <T> List<List<T>> batches(List<T> messages) {
        List<List<T>> result = new ArrayList<>();
        for (int i = 0; i < messages.size(); i += BATCH_SIZE) {
            result.add(messages.subList(i, Math.min(i + BATCH_SIZE, messages.size())));
        }
        return result;
    }
}
