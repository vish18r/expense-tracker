package com.expensetracker.api.rest.auth;


import com.expensetracker.core.service.auth.OtpRequestResult;
import com.expensetracker.core.service.auth.OtpService;
import com.expensetracker.core.service.auth.OtpVerifyResult;
import com.expensetracker.core.service.auth.SignupResult;
import com.expensetracker.api.rest.auth.dto.MessageResponse;
import com.expensetracker.api.rest.auth.dto.RequestOtpRequest;
import com.expensetracker.api.rest.auth.dto.SignupRequest;
import com.expensetracker.api.rest.auth.dto.TokenResponse;
import com.expensetracker.api.rest.auth.dto.VerifyOtpRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST controller for the email OTP sign-up and login flow.
 * Handles HTTP requests and delegates all business logic to {@link OtpService}.
 */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final OtpService otpService;

    /**
     * Creates the controller with its service dependency.
     *
     * @param otpService service handling OTP request/verify business logic
     */
    public AuthController(OtpService otpService) {
        this.otpService = otpService;
    }

    /**
     * Creates a new account for a first-time user and sends it a verification code.
     *
     * @param request the new user's email and phone number
     * @return 200 with a generic success message, 409 if the email already has an account,
     *         or 429 if rate-limited
     */
    @PostMapping("/signup")
    public ResponseEntity<MessageResponse> signup(@Valid @RequestBody SignupRequest request) {
        SignupResult result = otpService.signup(
                request.email(), request.phoneNumber(), request.firstName(), request.lastName()
        );

        if (result.isAlreadyExists()) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(new MessageResponse("An account already exists for that email. Please log in instead."));
        }

        if (result.isRateLimited()) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(new MessageResponse("Too many requests. Please try again later."));
        }

        return ResponseEntity.ok(new MessageResponse(OtpService.GENERIC_SUCCESS_MESSAGE));
    }

    /**
     * Requests a one-time verification code be sent to the given email.
     *
     * @param request the email to send a code to
     * @return 200 with a generic success message, or 429 if the email has been rate-limited
     */
    @PostMapping("/request-otp")
    public ResponseEntity<MessageResponse> requestOtp(@Valid @RequestBody RequestOtpRequest request) {
        OtpRequestResult result = otpService.requestOtp(request.email());

        if (result.isRateLimited()) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(new MessageResponse("Too many requests. Please try again later."));
        }

        return ResponseEntity.ok(new MessageResponse(OtpService.GENERIC_SUCCESS_MESSAGE));
    }

    /**
     * Verifies a submitted OTP code and, on success, returns a JWT.
     *
     * @param request the email and code to verify
     * @return 200 with a {@link com.expensetracker.auth.dto.TokenResponse} on success,
     *         or 401 with a generic invalid-code message on failure
     */
    @PostMapping("/verify-otp")
    public ResponseEntity<?> verifyOtp(@Valid @RequestBody VerifyOtpRequest request) {
        OtpVerifyResult result = otpService.verifyOtp(request.email(), request.code());

        if (result.isRateLimited()) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(new MessageResponse("Too many attempts. Please try again later."));
        }

        if (!result.success()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(new MessageResponse("Invalid or expired code."));
        }

        return ResponseEntity.ok(new TokenResponse(result.token()));
    }
}
