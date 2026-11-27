package com.expensetracker.ws;

import org.springframework.http.server.ServerHttpRequest;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.server.support.DefaultHandshakeHandler;

import java.security.Principal;
import java.util.Map;

/**
 * Resolves the STOMP session's {@link Principal} from the email stored by
 * {@link JwtHandshakeInterceptor}, so {@code SimpMessagingTemplate.convertAndSendToUser}
 * can target a specific authenticated user.
 */
@Component
public class JwtHandshakeHandler extends DefaultHandshakeHandler {

    /**
     * Builds a principal wrapping the authenticated user's email, or null if the handshake
     * was not authenticated (should not happen, since {@link JwtHandshakeInterceptor} rejects
     * unauthenticated handshakes before this is called).
     *
     * @param request    the handshake request
     * @param wsHandler  the target WebSocket handler
     * @param attributes session attributes populated during the handshake
     * @return a principal named after the user's email, or null
     */
    @Override
    @Nullable
    protected Principal determineUser(@NonNull ServerHttpRequest request,
                                       @NonNull WebSocketHandler wsHandler,
                                       @NonNull Map<String, Object> attributes) {
        Object email = attributes.get(JwtHandshakeInterceptor.EMAIL_ATTRIBUTE);
        if (email == null) {
            return null;
        }
        return () -> (String) email;
    }
}
