package com.expensetracker.core.service.auth;


import com.expensetracker.domain.entity.auth.OtpCodeEntity;
import com.expensetracker.domain.repository.auth.OtpCodeRepository;
import com.expensetracker.common.util.RateLimiter;
import com.expensetracker.core.service.mail.MailService;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.repository.user.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;

/**
 * Service layer for email OTP request and verification business logic.
 * Coordinates between {@link OtpCodeRepository}, {@link UserRepository}, {@link MailService}, and {@link JwtService}.
 */
@Service
public class OtpService {

    private static final int VERIFY_MAX_REQUESTS_PER_WINDOW = 10;
    private static final Duration VERIFY_REQUEST_WINDOW = Duration.ofMinutes(10);

    private final OtpCodeRepository otpCodeRepository;
    private final UserRepository userRepository;
    private final MailService mailService;
    private final JwtService jwtService;
    private final RateLimiter rateLimiter;
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();
    private final SecureRandom secureRandom = new SecureRandom();

    private final int otpExpirationMinutes;
    private final int otpMaxAttempts;
    private final int maxRequestsPerWindow;
    private final int requestWindowMinutes;

    /**
     * Creates the service with its collaborators and OTP policy settings.
     *
     * @param otpCodeRepository     repository for persisted OTP codes
     * @param userRepository        repository for users
     * @param mailService           service used to deliver OTP codes by email
     * @param jwtService            service used to issue JWTs on successful verification
     * @param rateLimiter           limiter guarding against excessive verify-otp calls per email
     * @param otpExpirationMinutes  minutes an OTP code remains valid after creation
     * @param otpMaxAttempts        maximum allowed verification attempts per code
     * @param maxRequestsPerWindow  maximum OTP requests allowed per email within the request window
     * @param requestWindowMinutes  length, in minutes, of the request rate-limit window
     */
    public OtpService(OtpCodeRepository otpCodeRepository,
                       UserRepository userRepository,
                       MailService mailService,
                       JwtService jwtService,
                       RateLimiter rateLimiter,
                       @Value("${app.otp.expiration-minutes}") int otpExpirationMinutes,
                       @Value("${app.otp.max-attempts}") int otpMaxAttempts,
                       @Value("${app.otp.max-requests-per-window}") int maxRequestsPerWindow,
                       @Value("${app.otp.request-window-minutes}") int requestWindowMinutes) {
        this.otpCodeRepository = otpCodeRepository;
        this.userRepository = userRepository;
        this.mailService = mailService;
        this.jwtService = jwtService;
        this.rateLimiter = rateLimiter;
        this.otpExpirationMinutes = otpExpirationMinutes;
        this.otpMaxAttempts = otpMaxAttempts;
        this.maxRequestsPerWindow = maxRequestsPerWindow;
        this.requestWindowMinutes = requestWindowMinutes;
    }

    /**
     * Generates and emails a one-time code for the given email, unless the per-email rate limit
     * has been reached. Always returns the same outcome/message regardless of whether the email
     * already has an account, except for rate limiting, which is intentionally observable only
     * via throttling.
     *
     * @param email the email to send a verification code to
     * @return {@link OtpRequestResult} indicating whether the code was sent or the request was rate-limited
     */
    @Transactional
    public OtpRequestResult requestOtp(String email) {
        String normalizedEmail = email.trim().toLowerCase();

        Instant windowStart = Instant.now().minus(requestWindowMinutes, ChronoUnit.MINUTES);
        long recentRequests = otpCodeRepository
                .findByEmailIgnoreCaseAndCreatedAtAfter(normalizedEmail, windowStart)
                .size();

        if (recentRequests >= maxRequestsPerWindow) {
            return OtpRequestResult.rateLimited();
        }

        String code = generateSixDigitCode();
        String codeHash = passwordEncoder.encode(code);
        Instant expiresAt = Instant.now().plus(otpExpirationMinutes, ChronoUnit.MINUTES);

        OtpCodeEntity otpCode = OtpCodeEntity.builder()
                .email(normalizedEmail)
                .codeHash(codeHash)
                .expiresAt(expiresAt)
                .build();
        otpCodeRepository.save(otpCode);

        mailService.sendOtpEmail(normalizedEmail, code);

        return OtpRequestResult.sent();
    }

    /**
     * Creates a new account for a first-time user and sends it a verification code. Rejects the
     * attempt if an account already exists for the email.
     *
     * @param email       the new user's email
     * @param phoneNumber the new user's phone number
     * @param firstName   the new user's first name
     * @param lastName    the new user's last name
     * @return {@link SignupResult} indicating success, an existing account, or rate limiting
     */
    @Transactional
    public SignupResult signup(String email, String phoneNumber, String firstName, String lastName) {
        String normalizedEmail = email.trim().toLowerCase();

        if (userRepository.findByEmailIgnoreCase(normalizedEmail).isPresent()) {
            return SignupResult.alreadyExists();
        }

        userRepository.save(UserEntity.builder()
                .email(normalizedEmail)
                .phoneNumber(phoneNumber)
                .firstName(firstName)
                .lastName(lastName)
                .build());

        OtpRequestResult otpResult = requestOtp(normalizedEmail);
        return otpResult.isRateLimited() ? SignupResult.rateLimited() : SignupResult.created();
    }

    /**
     * Verifies a submitted OTP code against the most recent unused code issued for the email.
     * On success, marks the code used, creates the user if new, and issues a JWT.
     *
     * @param email         the email the code was requested for
     * @param submittedCode the 6-digit code submitted by the caller
     * @return {@link OtpVerifyResult} carrying a JWT on success, or a failure result otherwise
     */
    @Transactional
    public OtpVerifyResult verifyOtp(String email, String submittedCode) {
        String normalizedEmail = email.trim().toLowerCase();

        if (!rateLimiter.allow(normalizedEmail, VERIFY_MAX_REQUESTS_PER_WINDOW, VERIFY_REQUEST_WINDOW)) {
            return OtpVerifyResult.rateLimited();
        }

        var otpOpt = otpCodeRepository
                .findTopByEmailIgnoreCaseAndUsedFalseOrderByCreatedAtDesc(normalizedEmail);

        if (otpOpt.isEmpty()) {
            return OtpVerifyResult.invalid();
        }

        OtpCodeEntity otpCode = otpOpt.get();

        if (otpCode.isUsed()) {
            return OtpVerifyResult.invalid();
        }

        if (isExpired(otpCode)) {
            return OtpVerifyResult.invalid();
        }

        if (otpCode.getAttempts() >= otpMaxAttempts) {
            return OtpVerifyResult.invalid();
        }

        boolean matches = passwordEncoder.matches(submittedCode, otpCode.getCodeHash());

        if (!matches) {
            recordFailedAttempt(otpCode);
            otpCodeRepository.save(otpCode);
            return OtpVerifyResult.invalid();
        }

        markUsed(otpCode);
        otpCodeRepository.save(otpCode);

        UserEntity user = userRepository.findByEmailIgnoreCase(normalizedEmail)
                .orElseGet(() -> UserEntity.builder().email(normalizedEmail).build());
        user.setVerified(true);
        userRepository.save(user);

        String token = jwtService.generateToken(normalizedEmail,user.getSessionVersion());
        return OtpVerifyResult.success(token);
    }

    /**
     * Verifies a submitted code for an arbitrary email address, consuming it on success,
     * without creating, verifying, or issuing a JWT for any user account. Used to prove
     * ownership of an address for a purpose other than login/signup (e.g. confirming a
     * reminder-email address).
     *
     * @param email         the email the code was requested for
     * @param submittedCode the 6-digit code submitted by the caller
     * @return true if the code is valid and was just consumed; false otherwise (including rate limiting)
     */
    @Transactional
    public boolean verifyCodeOwnershipOnly(String email, String submittedCode) {
        String normalizedEmail = email.trim().toLowerCase();

        if (!rateLimiter.allow("email-ownership:" + normalizedEmail, VERIFY_MAX_REQUESTS_PER_WINDOW, VERIFY_REQUEST_WINDOW)) {
            return false;
        }

        var otpOpt = otpCodeRepository
                .findTopByEmailIgnoreCaseAndUsedFalseOrderByCreatedAtDesc(normalizedEmail);
        if (otpOpt.isEmpty()) {
            return false;
        }

        OtpCodeEntity otpCode = otpOpt.get();
        if (otpCode.isUsed() || isExpired(otpCode) || otpCode.getAttempts() >= otpMaxAttempts) {
            return false;
        }

        boolean matches = passwordEncoder.matches(submittedCode, otpCode.getCodeHash());
        if (!matches) {
            recordFailedAttempt(otpCode);
            otpCodeRepository.save(otpCode);
            return false;
        }

        markUsed(otpCode);
        otpCodeRepository.save(otpCode);
        return true;
    }

    public boolean isExpired(OtpCodeEntity otpCode) {
        return Instant.now().isAfter(otpCode.getExpiresAt());
    }

    public void recordFailedAttempt(OtpCodeEntity otpCode) {
        otpCode.setAttempts(otpCode.getAttempts() + 1);
    }

    public void markUsed(OtpCodeEntity otpCode) {
        otpCode.setUsed(true);
    }

    /**
     * Generates a random 6-digit numeric code.
     *
     * @return a 6-digit code as a string
     */
    private String generateSixDigitCode() {
        int code = 100000 + secureRandom.nextInt(900000);
        return String.valueOf(code);
    }
}
