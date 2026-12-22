package com.expensetracker.api.rest.auth;

import com.expensetracker.api.rest.auth.dto.GoogleAuthRequest;
import com.expensetracker.api.rest.auth.dto.MessageResponse;
import com.expensetracker.api.rest.auth.dto.TokenResponse;
import com.expensetracker.common.util.RateLimiter;
import com.expensetracker.core.service.auth.GoogleAuthResult;
import com.expensetracker.core.service.auth.GoogleAuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;

/**
 * REST controller for Google sign-in.
 */
@RestController
@RequestMapping("/api/auth")
public class GoogleAuthController {

    private static final int MAX_ATTEMPTS_PER_WINDOW = 10;
    private static final Duration WINDOW = Duration.ofMinutes(1);

    private final GoogleAuthService googleAuthService;
    private final RateLimiter rateLimiter;

    public GoogleAuthController(GoogleAuthService googleAuthService, RateLimiter rateLimiter) {
        this.googleAuthService = googleAuthService;
        this.rateLimiter = rateLimiter;
    }

    /**
     * @return 200 with a {@link TokenResponse}, 401 for invalid tokens, 404 for unknown accounts, 403 for blocked accounts or 501 if unconfigured
     */
    @PostMapping(path = "/google",
            produces = MediaType.APPLICATION_JSON_VALUE,
            consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> google(@Valid @RequestBody GoogleAuthRequest request, HttpServletRequest http) {
        String forwarded = http.getHeader("X-Forwarded-For");
        String client = forwarded != null && !forwarded.isBlank() ? forwarded.split(",")[0].trim() : http.getRemoteAddr();
        if (!rateLimiter.allow("google:" + client, MAX_ATTEMPTS_PER_WINDOW, WINDOW)) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(new MessageResponse("Too many attempts. Please try again later."));
        }
        GoogleAuthResult result = googleAuthService.signIn(request.idToken());

        return switch (result.status()) {
            case NOT_CONFIGURED -> ResponseEntity.status(HttpStatus.NOT_IMPLEMENTED)
                    .body(new MessageResponse("Google sign-in is not configured"));
            case INVALID -> ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(new MessageResponse("Invalid Google sign-in token"));
            case NOT_FOUND -> ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(new MessageResponse("User not found"));
            case BLOCKED -> ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(new MessageResponse("Google sign-in unavailable. Try signing in with your password."));
            case SUCCESS -> ResponseEntity.ok(new TokenResponse(result.token()));
        };
    }
}
