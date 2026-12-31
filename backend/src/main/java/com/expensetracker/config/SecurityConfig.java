package com.expensetracker.config;


import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

/**
 * Spring Security configuration establishing stateless JWT authentication and the
 * public/protected endpoint split for this API.
 */
@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthenticationFilter;

    /**
     * Creates the configuration with its JWT filter dependency.
     *
     * @param jwtAuthenticationFilter filter that authenticates requests bearing a valid JWT
     */
    public SecurityConfig(JwtAuthenticationFilter jwtAuthenticationFilter) {
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
    }

    /**
     * Builds the security filter chain: disables CSRF, enforces stateless sessions, permits
     * the OTP request/verify endpoints and the H2 console, and requires authentication elsewhere.
     *
     * @param http the security configuration builder
     * @return the configured {@link SecurityFilterChain}
     * @throws Exception if the security configuration cannot be built
     */
    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .csrf(csrf -> csrf.disable())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(errors -> errors.authenticationEntryPoint((request, response, cause) -> {
                    // Expired or invalid bearer credentials reach this point only on protected routes.
                    String header = request.getHeader("Authorization");
                    if (header != null && header.startsWith("Bearer ")) {
                        JwtAuthenticationFilter.rejectUnauthorized(response);
                    } else {
                        response.sendError(403);
                    }
                }))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(
                                "/api/auth/signup", "/api/auth/request-otp", "/api/auth/verify-otp",
                                "/api/auth/register", "/api/auth/verify-email", "/api/auth/login",
                                "/api/auth/forgot-password", "/api/auth/send-email-code", "/api/auth/confirm-email-code", "/api/auth/google",
                                "/api/health",
                                "/delete-account", "/delete-account.html"
                        ).permitAll()
                        .requestMatchers("/h2-console/**").permitAll()
                        // Spring forwards ResponseStatusException (400/404/409...) to /error; without this the
                        // forward is re-authorized with no token and every such error became a bare 403.
                        .requestMatchers("/error").permitAll()
                        .requestMatchers("/api/admin/users", "/api/admin/users/**").hasRole("SUPER_ADMIN")
                        .anyRequest().authenticated()
                )
                .headers(headers -> headers.frameOptions(frame -> frame.sameOrigin()))
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }
}
