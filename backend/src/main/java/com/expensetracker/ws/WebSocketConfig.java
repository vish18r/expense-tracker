package com.expensetracker.ws;

import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

/**
 * Configures the STOMP-over-WebSocket endpoint used to push live data-change events
 * to each user's connected devices.
 */
@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    private final JwtHandshakeInterceptor jwtHandshakeInterceptor;
    private final JwtHandshakeHandler jwtHandshakeHandler;

    /**
     * Creates the configuration with its JWT handshake dependencies.
     *
     * @param jwtHandshakeInterceptor extracts and validates the JWT from the handshake request
     * @param jwtHandshakeHandler     resolves the authenticated user as the STOMP session's principal
     */
    public WebSocketConfig(JwtHandshakeInterceptor jwtHandshakeInterceptor, JwtHandshakeHandler jwtHandshakeHandler) {
        this.jwtHandshakeInterceptor = jwtHandshakeInterceptor;
        this.jwtHandshakeHandler = jwtHandshakeHandler;
    }

    /**
     * Registers the {@code /ws} STOMP endpoint (with SockJS fallback), authenticated via a JWT
     * passed as the {@code token} query parameter.
     *
     * @param registry the endpoint registry
     */
    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws")
                .setHandshakeHandler(jwtHandshakeHandler)
                .addInterceptors(jwtHandshakeInterceptor)
                .setAllowedOriginPatterns("*")
                .withSockJS();
    }

    /**
     * Enables a simple in-memory broker for {@code /queue} (user-targeted) and {@code /topic}
     * destinations, with {@code /app} as the application destination prefix.
     *
     * @param registry the message broker registry
     */
    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        registry.enableSimpleBroker("/queue", "/topic");
        registry.setApplicationDestinationPrefixes("/app");
    }
}
