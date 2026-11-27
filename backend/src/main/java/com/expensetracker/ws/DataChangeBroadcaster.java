package com.expensetracker.ws;

import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.UUID;

/**
 * Pushes a {@link DataChangeEvent} to a specific user's connected devices over the
 * {@code /user/queue/updates} STOMP destination.
 */
@Component
public class DataChangeBroadcaster {

    private final SimpMessagingTemplate messagingTemplate;

    /**
     * Creates the broadcaster with its messaging dependency.
     *
     * @param messagingTemplate template used to send to a specific user's session
     */
    public DataChangeBroadcaster(SimpMessagingTemplate messagingTemplate) {
        this.messagingTemplate = messagingTemplate;
    }

    /**
     * Notifies the given user's connected devices that one of their records changed.
     *
     * @param email      the user's email, used as the STOMP principal name
     * @param entityType the kind of record that changed (e.g. {@code "transaction"})
     * @param action     the change that occurred (e.g. {@code "created"}, {@code "updated"}, {@code "deleted"})
     * @param id         the id of the changed record
     */
    public void notifyDataChanged(String email, String entityType, String action, UUID id) {
        messagingTemplate.convertAndSendToUser(
                email, "/queue/updates", new DataChangeEvent(entityType, action, id, Instant.now())
        );
    }
}
