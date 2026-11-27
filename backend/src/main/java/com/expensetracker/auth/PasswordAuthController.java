package com.expensetracker.auth;

import com.expensetracker.auth.dto.ForgotPasswordRequest;
import com.expensetracker.auth.dto.LoginRequest;
import com.expensetracker.auth.dto.MessageResponse;
import com.expensetracker.auth.dto.RegisterRequest;
import com.expensetracker.auth.dto.TokenResponse;
import com.expensetracker.auth.dto.VerifyEmailRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST controller for password-based registration, email verification, login, and password
 * reset requests. Handles HTTP requests and delegates all business logic to
 * {@link PasswordAuthService}.
 */
@RestController
@RequestMapping("/api/auth")
public class PasswordAuthController {

    private static final String GENERIC_RATE_LIMITED_MESSAGE = "Too many requests. Please try again later.";

    private final PasswordAuthService passwordAuthService;

    /**
     * Creates the controller with its service dependency.
     *
     * @param passwordAuthService service handling password-based auth business logic
     */
    public PasswordAuthController(PasswordAuthService passwordAuthService) {
        this.passwordAuthService = passwordAuthService;
    }

    /**
     * Registers a new unverified account and sends it an email verification code.
     *
     * @param request the new account's details
     * @return 200 with a generic success message, 409 if the email already has an account,
     *         or 429 if rate-limited
     */
    @PostMapping("/register")
    public ResponseEntity<MessageResponse> register(@Valid @RequestBody RegisterRequest request) {
        RegisterResult result = passwordAuthService.register(
                request.firstName(), request.lastName(), request.email(), request.mobile(), request.password()
        );

        if (result.isAlreadyExists()) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(new MessageResponse("An account already exists for that email. Please log in instead."));
        }

        if (result.isRateLimited()) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).body(new MessageResponse(GENERIC_RATE_LIMITED_MESSAGE));
        }

        return ResponseEntity.ok(new MessageResponse("A verification code has been sent to your email."));
    }

    /**
     * Verifies a newly registered account's email with its OTP code and, on success, returns a JWT.
     *
     * @param request the email and code to verify
     * @return 200 with a {@link TokenResponse} on success, 401 on an invalid/expired code,
     *         or 429 if rate-limited
     */
    @PostMapping("/verify-email")
    public ResponseEntity<?> verifyEmail(@Valid @RequestBody VerifyEmailRequest request) {
        VerifyEmailResult result = passwordAuthService.verifyEmail(request.email(), request.code());

        if (result.isRateLimited()) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).body(new MessageResponse(GENERIC_RATE_LIMITED_MESSAGE));
        }

        if (!result.success()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(new MessageResponse("Invalid or expired code."));
        }

        return ResponseEntity.ok(new TokenResponse(result.token()));
    }

    /**
     * Authenticates a user by email or mobile number and password.
     *
     * @param request the identifier and password
     * @return 200 with a {@link TokenResponse} on success, 401 on invalid credentials or an
     *         unverified account, or 429 if rate-limited
     */
    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody LoginRequest request) {
        LoginResult result = passwordAuthService.login(request.identifier(), request.password());

        if (result.isRateLimited()) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).body(new MessageResponse(GENERIC_RATE_LIMITED_MESSAGE));
        }

        if (result.isUnverified()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(new MessageResponse("Please verify your email before logging in."));
        }

        if (!result.success()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(new MessageResponse("Invalid email/mobile number or password."));
        }

        return ResponseEntity.ok(new TokenResponse(result.token()));
    }

    /**
     * Initiates a password reset for the given identifier. Always returns the same message
     * regardless of whether the identifier matches an account.
     *
     * @param request the identifier to look up
     * @return 200 with a generic message, or 429 if rate-limited
     */
    @PostMapping("/forgot-password")
    public ResponseEntity<MessageResponse> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        boolean rateLimited = passwordAuthService.forgotPassword(request.identifier());

        if (rateLimited) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).body(new MessageResponse(GENERIC_RATE_LIMITED_MESSAGE));
        }

        return ResponseEntity.ok(new MessageResponse(
                "If an account exists for that identifier, password reset instructions have been sent."));
    }
}
