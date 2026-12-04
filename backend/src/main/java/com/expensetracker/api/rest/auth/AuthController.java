package com.expensetracker.api.rest.auth;


import com.expensetracker.common.util.MessageUtil;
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
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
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

    private static final Logger logger = LoggerFactory.getLogger(AuthController.class);

    private final OtpService otpService;
    private final MessageUtil messageUtil;

    /**
     * Creates the controller with its dependencies.
     *
     * @param otpService  service handling OTP request/verify business logic
     * @param messageUtil resolver for user-facing response messages
     */
    public AuthController(OtpService otpService, MessageUtil messageUtil) {
        this.otpService = otpService;
        this.messageUtil = messageUtil;
    }

    /**
     * Creates a new account for a first-time user and sends it a verification code.
     *
     * @param request the new user's email and phone number
     * @return 200 with a generic success message, 409 if the email already has an account,
     *         or 429 if rate-limited
     */
    @PostMapping(path = "/signup",
            produces = MediaType.APPLICATION_JSON_VALUE,
            consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<MessageResponse> signup(@Valid @RequestBody SignupRequest request) {
        logger.info("--Inside signup method--");

        SignupResult result = otpService.signup(
                request.email(), request.phoneNumber(), request.firstName(), request.lastName()
        );

        if (result.isAlreadyExists()) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(new MessageResponse(messageUtil.get("auth.account.exists")));
        }

        if (result.isRateLimited()) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(new MessageResponse(messageUtil.get("common.rate.limited")));
        }

        return ResponseEntity.status(HttpStatus.OK).body(new MessageResponse(messageUtil.get("auth.otp.sent.generic")));
    }

    /**
     * Requests a one-time verification code be sent to the given email.
     *
     * @param request the email to send a code to
     * @return 200 with a generic success message, or 429 if the email has been rate-limited
     */
    @PostMapping(path = "/request-otp",
            produces = MediaType.APPLICATION_JSON_VALUE,
            consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<MessageResponse> requestOtp(@Valid @RequestBody RequestOtpRequest request) {
        logger.info("--Inside requestOtp method--");

        OtpRequestResult result = otpService.requestOtp(request.email());

        if (result.isRateLimited()) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(new MessageResponse(messageUtil.get("common.rate.limited")));
        }

        return ResponseEntity.status(HttpStatus.OK).body(new MessageResponse(messageUtil.get("auth.otp.sent.generic")));
    }

    /**
     * Verifies a submitted OTP code and, on success, returns a JWT.
     *
     * @param request the email and code to verify
     * @return 200 with a {@link com.expensetracker.auth.dto.TokenResponse} on success,
     *         or 401 with a generic invalid-code message on failure
     */
    @PostMapping(path = "/verify-otp",
            produces = MediaType.APPLICATION_JSON_VALUE,
            consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> verifyOtp(@Valid @RequestBody VerifyOtpRequest request) {
        logger.info("--Inside verifyOtp method--");

        OtpVerifyResult result = otpService.verifyOtp(request.email(), request.code());

        if (result.isRateLimited()) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(new MessageResponse(messageUtil.get("auth.otp.too.many.attempts")));
        }

        if (!result.success()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(new MessageResponse(messageUtil.get("auth.code.invalid")));
        }

        return ResponseEntity.status(HttpStatus.OK).body(new TokenResponse(result.token()));
    }
}
