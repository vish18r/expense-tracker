package com.expensetracker.config;


import com.expensetracker.core.service.auth.JwtService;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.repository.user.UserRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.lang.NonNull;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;

/**
 * Servlet filter that authenticates requests carrying a valid JWT in the {@code Authorization} header.
 */
@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {
    private static final String VERIFIED = JwtAuthenticationFilter.class.getName() + ".verified";

    // GET handlers may reuse this request's verified identity. Writes need a managed entity.
    public static Optional<UserEntity> verifiedRead(java.security.Principal principal) {
        var attributes = org.springframework.web.context.request.RequestContextHolder.getRequestAttributes();
        if (attributes instanceof org.springframework.web.context.request.ServletRequestAttributes servlet
                && servlet.getRequest().getAttribute(VERIFIED) instanceof UserEntity account
                && principal != null && account.getEmail().equalsIgnoreCase(principal.getName())) {
            return Optional.of(account);
        }
        return Optional.empty();
    }


    private final JwtService jwtService;
    private final UserRepository userRepository;

    /**
     * Creates the filter with its dependencies.
     *
     * @param jwtService     service used to validate and parse JWTs
     * @param userRepository used to load the account's role and enabled flag
     */
    public JwtAuthenticationFilter(JwtService jwtService, UserRepository userRepository) {
        this.jwtService = jwtService;
        this.userRepository = userRepository;
    }

    /**
     * Extracts and validates a bearer JWT from the request, if present, and populates the
     * security context with the authenticated subject.
     *
     * @param request     the incoming HTTP request
     * @param response    the outgoing HTTP response
     * @param filterChain the remaining filter chain
     * @throws ServletException if the filter chain fails
     * @throws IOException      if an I/O error occurs during filtering
     */
    @Override
    protected void doFilterInternal(@NonNull HttpServletRequest request,
                                     @NonNull HttpServletResponse response,
                                     @NonNull FilterChain filterChain) throws ServletException, IOException {
        String header = request.getHeader("Authorization");

        if (header != null && header.startsWith("Bearer ")) {
            String token = header.substring(7);
            var verified = jwtService.verify(token);
            var subject = verified.map(JwtService.Verified::subject);

            if (subject.isPresent() && SecurityContextHolder.getContext().getAuthentication() == null) {
                // The role comes from the database on every request, and a disabled or deleted account is
                // simply not authenticated, so disabling a user takes effect immediately for existing tokens.
                Optional<UserEntity> user = userRepository.findByEmailIgnoreCase(subject.get());
                // A validly signed token whose account no longer exists (deleted), or that was issued before the
                // current account with that email was created (the email was registered again), gets a 401.
                if (user.isEmpty() || issuedBeforeAccountExisted(verified.get().issuedAt(), user.get())) {
                    rejectUnauthorized(response);
                    return;
                }
                UserEntity account = user.get();
                if (!account.isEnabled() || verified.get().version() != account.getSessionVersion()
                        || account.getTempPasswordExpiresAt()!=null && !account.getTempPasswordExpiresAt().isAfter(Instant.now())) {
                    rejectUnauthorized(response);
                    return;
                }
                String path = request.getRequestURI().substring(request.getContextPath().length());
                boolean passwordRoute = path.equals("/api/auth/change-password") || path.equals("/api/auth/logout");
                if (!passwordRoute && (account.isMustChangePassword()
                        || account.getRole().name().equals("GENERAL_USER") && !path.equals("/api/auth/me")
                        && !("GET".equals(request.getMethod()) && (path.equals("/api/me/ledger") || path.equals("/api/notifications") || path.matches("/api/users/[^/]+/ledger")))
                        && !("GET".equals(request.getMethod()) && path.equals("/api/notifications/unread-count"))
                        && !("POST".equals(request.getMethod()) && path.equals("/api/notifications/read-all"))
                        && !("PATCH".equals(request.getMethod()) && path.matches("/api/notifications/[a-fA-F0-9-]{36}/read"))
                        && !("DELETE".equals(request.getMethod()) && path.matches("/api/notifications/[a-fA-F0-9-]{36}"))
                        && !path.equals("/api/me/profile") && !path.equals("/api/me/dashboard")
                        && !("GET".equals(request.getMethod()) && path.matches("/api/(users/[^/]+(/dashboard|/khata)?|admin/admins/[^/]+/dashboard)"))
                        && !(path.equals("/api/khata") && ("GET".equals(request.getMethod()) || "POST".equals(request.getMethod())))
                        && !path.equals("/api/khata/summary"))) {
                    response.setStatus(403);
                    response.setContentType("application/json");
                    response.getWriter().write(new com.fasterxml.jackson.databind.ObjectMapper()
                            .writeValueAsString(com.expensetracker.ApiErrors.body(403)));
                    return;
                }
                if (account.isEnabled()) {
                    var authentication = new UsernamePasswordAuthenticationToken(
                            subject.get(), null,
                            List.of(new SimpleGrantedAuthority("ROLE_" + user.get().getRole().name())));
                    SecurityContextHolder.getContext().setAuthentication(authentication);
                    if ("GET".equals(request.getMethod())) request.setAttribute(VERIFIED, account);
                }
            }
        }

        filterChain.doFilter(request, response);
    }

    private boolean issuedBeforeAccountExisted(Optional<Instant> issuedAt, UserEntity user) {
        return issuedAt.isPresent() && user.getCreatedAt() != null
                && issuedAt.get().isBefore(user.getCreatedAt().truncatedTo(ChronoUnit.SECONDS));
    }

    static void rejectUnauthorized(HttpServletResponse response) throws IOException {
        response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
        response.setContentType("application/json");
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        var body = com.expensetracker.ApiErrors.body(401);
        body.put("sessionInvalid", true);
        response.getWriter().write(new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(body));
    }
}
