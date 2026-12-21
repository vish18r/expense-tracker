package com.expensetracker.ws;

import com.expensetracker.core.service.auth.JwtService;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.http.server.ServletServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.server.HandshakeInterceptor;

import java.util.Map;
import java.util.Optional;

/**
 * Validates the JWT passed as the {@code token} query parameter on the WebSocket handshake,
 * rejecting the upgrade if it is missing or invalid.
 */
@Component
public class JwtHandshakeInterceptor implements HandshakeInterceptor {

    /**
     * Attribute key under which the resolved subject email is stored for {@link JwtHandshakeHandler}.
     */
    public static final String EMAIL_ATTRIBUTE = "email";

    private final JwtService jwtService;

    /**
     * Creates the interceptor with its JWT validation dependency.
     *
     * @param jwtService service used to validate and parse JWTs
     */
    private final com.expensetracker.domain.repository.user.UserRepository users;
    public JwtHandshakeInterceptor(JwtService jwtService, com.expensetracker.domain.repository.user.UserRepository users) {
        this.users = users;
        this.jwtService = jwtService;
    }

    /**
     * Validates the handshake request's {@code token} query parameter and stores the resolved
     * email in the session attributes for {@link JwtHandshakeHandler} to pick up.
     *
     * @param request    the handshake request
     * @param response   the handshake response
     * @param wsHandler  the target WebSocket handler
     * @param attributes session attributes to populate
     * @return true to proceed with the handshake, false to reject it
     */
    @Override
    public boolean beforeHandshake(ServerHttpRequest request, ServerHttpResponse response,
                                    WebSocketHandler wsHandler, Map<String, Object> attributes) {
        if (!(request instanceof ServletServerHttpRequest servletRequest)) {
            return false;
        }

        String token = servletRequest.getServletRequest().getParameter("token");
        if (token == null) {
            return false;
        }

        Optional<String> email = jwtService.parseSubject(token);
        if (email.flatMap(users::findByEmailIgnoreCase).filter(u -> u.isEnabled() && !u.isMustChangePassword()
                && !u.getRole().name().equals("GENERAL_USER") && jwtService.current(token,u.getSessionVersion())).isEmpty()) {
            return false;
        }

        attributes.put(EMAIL_ATTRIBUTE, email.get());
        return true;
    }

    /**
     * No-op; nothing to do after the handshake completes.
     *
     * @param request   the handshake request
     * @param response  the handshake response
     * @param wsHandler the target WebSocket handler
     * @param exception any exception raised during the handshake, or null
     */
    @Override
    public void afterHandshake(ServerHttpRequest request, ServerHttpResponse response,
                                WebSocketHandler wsHandler, Exception exception) {
        // Nothing to do.
    }
}
