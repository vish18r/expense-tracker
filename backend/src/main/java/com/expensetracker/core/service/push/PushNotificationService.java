package com.expensetracker.core.service.push;


import com.expensetracker.domain.entity.push.DeviceTokenEntity;
import com.expensetracker.domain.repository.push.DeviceTokenRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Service for sending Firebase Cloud Messaging push notifications to a user's registered
 * device tokens. Skips sending entirely when no FCM server key is configured.
 */
@Service
public class PushNotificationService {

    private static final Logger log = LoggerFactory.getLogger(PushNotificationService.class);
    private static final String FCM_LEGACY_SEND_URL = "https://fcm.googleapis.com/fcm/send";

    private final DeviceTokenRepository deviceTokenRepository;
    private final RestTemplate restTemplate = new RestTemplate(com.expensetracker.config.HttpDeadlines.requests());
    private final PushCircuit circuit = new PushCircuit(System::nanoTime);
    private final String fcmServerKey;

    /**
     * Creates the service, reading the FCM server key from configuration.
     *
     * @param deviceTokenRepository repository for registered device tokens
     * @param fcmServerKey          the configured FCM server key, or blank/null to disable sending
     */
    public PushNotificationService(DeviceTokenRepository deviceTokenRepository,
                                    @Value("${app.fcm.server-key:}") String fcmServerKey) {
        this.deviceTokenRepository = deviceTokenRepository;
        this.fcmServerKey = fcmServerKey;
    }

    /**
     * Checks whether an FCM server key is configured.
     *
     * @return true if push notifications can be sent
     */
    public boolean isConfigured() {
        return fcmServerKey != null && !fcmServerKey.isBlank();
    }

    /**
     * Sends a push notification to every device registered for the given user. Skipped (and
     * logged) entirely if no FCM server key is configured; a failure for one device never
     * throws or affects other devices.
     *
     * Runs off the request thread (see {@link com.expensetracker.config.AsyncConfig}) so the
     * caller's HTTP response never waits on this network call to FCM.
     *
     * @param userId the user whose devices should be notified
     * @param title  the notification title
     * @param body   the notification body
     */
    @Async
    public void sendToUser(UUID userId, String title, String body) {
        if (!isConfigured()) {
            log.debug("FCM server key not configured; skipping push notification.");
            return;
        }

        for (DeviceTokenEntity deviceToken : deviceTokenRepository.findByUserId(userId)) {
            try {
                if (!circuit.acquire()) return;
                sendToToken(deviceToken.getToken(), title, body);
                circuit.complete(false);
            } catch (Exception e) {
                circuit.complete(e instanceof org.springframework.web.client.ResourceAccessException
                        || e instanceof org.springframework.web.client.HttpServerErrorException
                        || e instanceof org.springframework.web.client.HttpClientErrorException.TooManyRequests);
                log.warn("Failed to send push notification to a device token: {}", e.getClass().getSimpleName());
            }
        }
    }

    private void sendToToken(String token, String title, String body) {
        HttpHeaders headers = new HttpHeaders();
        headers.set("Authorization", "key=" + fcmServerKey);
        headers.set("Content-Type", "application/json");

        Map<String, Object> notification = new LinkedHashMap<>();
        notification.put("title", title);
        notification.put("body", body);

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("to", token);
        payload.put("notification", notification);

        restTemplate.postForEntity(FCM_LEGACY_SEND_URL, new HttpEntity<>(payload, headers), String.class);
    }
}
