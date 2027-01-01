package com.expensetracker.core.service.auth;


import com.expensetracker.domain.entity.auth.OtpCodeEntity;
import com.expensetracker.domain.repository.auth.OtpCodeRepository;
import com.expensetracker.common.util.PasswordRules;
import com.expensetracker.common.util.RateLimiter;
import com.expensetracker.core.service.audit.AuditService;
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
import java.util.Optional;

/**
 * Service layer for password-based registration, email verification, login, and password
 * reset requests. Coordinates between {@link UserRepository}, {@link OtpCodeRepository},
 * {@link MailService}, and {@link JwtService}.
 */
@Service
public class PasswordAuthService {

    private static final int MAX_FAILED_ATTEMPTS = 5;
    private static final Duration LOCKOUT_DURATION = Duration.ofMinutes(15);
    private static final int LOGIN_MAX_REQUESTS_PER_IP = 30;
    private static final int LOGIN_MAX_REQUESTS_PER_WINDOW = 10;
    private static final Duration LOGIN_REQUEST_WINDOW = Duration.ofMinutes(10);
    private static final int FORGOT_PASSWORD_MAX_REQUESTS_PER_WINDOW = 3;
    private static final Duration FORGOT_PASSWORD_REQUEST_WINDOW = Duration.ofMinutes(10);
    private static final int VERIFY_EMAIL_MAX_REQUESTS_PER_WINDOW = 10;
    private static final Duration VERIFY_EMAIL_REQUEST_WINDOW = Duration.ofMinutes(10);
    private static final int EMAIL_CODE_MAX_REQUESTS_PER_WINDOW = 5;
    private static final Duration EMAIL_CODE_REQUEST_WINDOW = Duration.ofMinutes(10);

    private final UserRepository userRepository;
    private final OtpCodeRepository otpCodeRepository;
    private final MailService mailService;
    private final OtpService otpService;
    private final JwtService jwtService;
    private final RateLimiter rateLimiter;
    private final AuditService auditService;
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();
    private final SecureRandom secureRandom = new SecureRandom();
    private static final int TEMP_PASSWORD_LENGTH = 10;
    private static final long TEMP_PASSWORD_HOURS = 24;

    private final int otpExpirationMinutes;
    private final int otpMaxAttempts;
    private final int registerMaxRequestsPerWindow;
    private final int registerRequestWindowMinutes;

    /**
     * Creates the service with its collaborators and OTP policy settings.
     *
     * @param userRepository               repository for users
     * @param otpCodeRepository            repository for persisted OTP codes
     * @param mailService                  service used to deliver OTP codes by email
     * @param jwtService                   service used to issue JWTs
     * @param rateLimiter                  limiter guarding against excessive login/verify/forgot calls
     * @param otpExpirationMinutes         minutes an OTP code remains valid after creation
     * @param otpMaxAttempts               maximum allowed verification attempts per code
     * @param registerMaxRequestsPerWindow maximum register requests allowed per email within the window
     * @param registerRequestWindowMinutes length, in minutes, of the register rate-limit window
     */
    public PasswordAuthService(UserRepository userRepository,
                                OtpCodeRepository otpCodeRepository,
                                MailService mailService,
                                OtpService otpService,
                                JwtService jwtService,
                                RateLimiter rateLimiter,
                                AuditService auditService,
                                @Value("${app.otp.expiration-minutes}") int otpExpirationMinutes,
                                @Value("${app.otp.max-attempts}") int otpMaxAttempts,
                                @Value("${app.otp.max-requests-per-window}") int registerMaxRequestsPerWindow,
                                @Value("${app.otp.request-window-minutes}") int registerRequestWindowMinutes) {
        this.userRepository = userRepository;
        this.otpCodeRepository = otpCodeRepository;
        this.mailService = mailService;
        this.otpService = otpService;
        this.jwtService = jwtService;
        this.rateLimiter = rateLimiter;
        this.auditService = auditService;
        this.otpExpirationMinutes = otpExpirationMinutes;
        this.otpMaxAttempts = otpMaxAttempts;
        this.registerMaxRequestsPerWindow = registerMaxRequestsPerWindow;
        this.registerRequestWindowMinutes = registerRequestWindowMinutes;
    }

    /**
     * Creates a new unverified account and emails it a 6-digit verification code.
     *
     * @param firstName the new user's first name
     * @param lastName  the new user's last name
     * @param email     the new user's email
     * @param mobile    the new user's mobile number
     * @param password  the new user's chosen password, to be hashed with BCrypt
     * @return {@link RegisterResult} indicating success, an existing account, or rate limiting
     */
    @Transactional
    public RegisterResult register(String firstName, String lastName, String email, String mobile, String password) {
        return register(firstName,lastName,email,mobile,password,null);
    }

    @Transactional
    public RegisterResult register(String firstName,String lastName,String email,String mobile,String password,String shopName) {
        return register(firstName,lastName,email,mobile,password,shopName,false);
    }

    /**
     * @param skipEmailVerification true when the app did not verify the email with an OTP: the account is
     *                              created already verified and no code is emailed
     */
    @Transactional
    public RegisterResult register(String firstName,String lastName,String email,String mobile,String password,String shopName,boolean skipEmailVerification) {
        if (userRepository.findByPhoneNumber(mobile.trim()).isPresent()) return RegisterResult.phoneAlreadyExists();
        String normalizedEmail = email.trim().toLowerCase();

        if (userRepository.findByEmailIgnoreCase(normalizedEmail).isPresent()) {
            return RegisterResult.alreadyExists();
        }

        Instant windowStart = Instant.now().minus(registerRequestWindowMinutes, ChronoUnit.MINUTES);
        long recentRequests = otpCodeRepository
                .findByEmailIgnoreCaseAndCreatedAtAfter(normalizedEmail, windowStart)
                .size();
        if (recentRequests >= registerMaxRequestsPerWindow) {
            return RegisterResult.rateLimited();
        }

        UserEntity user = UserEntity.builder()
                .email(normalizedEmail)
                .phoneNumber(mobile.trim())
                .shopName(shopName == null || shopName.isBlank() ? firstName.trim() + " Shop" : shopName.trim())
                .firstName(firstName.trim())
                .lastName(lastName.trim())
                .build();
        user.setPasswordHash(passwordEncoder.encode(password));

        boolean alreadyConfirmed = otpCodeRepository
                .findTopByEmailIgnoreCaseAndUsedTrueOrderByCreatedAtDesc(normalizedEmail)
                .filter(code -> !otpService.isExpired(code))
                .isPresent();

        if (alreadyConfirmed || skipEmailVerification) {
            user.setVerified(true);
            userRepository.save(user);
            return RegisterResult.createdVerified(jwtService.generateToken(user.getEmail(),user.getSessionVersion()));
        }

        userRepository.save(user);
        sendCode(normalizedEmail);
        return RegisterResult.created();
    }

    /**
     * Emails a 6-digit verification code to an address before an account is created for it,
     * so the signup form can confirm ownership of the email up front.
     *
     * @param email the email to verify
     * @return {@link SendEmailCodeResult} indicating success, an existing account, or rate limiting
     */
    @Transactional
    public SendEmailCodeResult sendEmailVerificationCode(String email) {
        String normalizedEmail = email.trim().toLowerCase();

        if (userRepository.findByEmailIgnoreCase(normalizedEmail).isPresent()) {
            return SendEmailCodeResult.alreadyExists();
        }

        if (!rateLimiter.allow("email-code:" + normalizedEmail, EMAIL_CODE_MAX_REQUESTS_PER_WINDOW, EMAIL_CODE_REQUEST_WINDOW)) {
            return SendEmailCodeResult.rateLimited();
        }

        sendCode(normalizedEmail);
        return SendEmailCodeResult.sent();
    }

    /**
     * Confirms a verification code sent before registration, so the signup form can mark the
     * email as verified ahead of the rest of the form being completed.
     *
     * @param email         the email being verified
     * @param submittedCode the 6-digit code submitted by the caller
     * @return {@link ConfirmEmailCodeResult} indicating success, invalidity, or rate limiting
     */
    @Transactional
    public ConfirmEmailCodeResult confirmEmailVerificationCode(String email, String submittedCode) {
        String normalizedEmail = email.trim().toLowerCase();

        if (!rateLimiter.allow("confirm-email-code:" + normalizedEmail, VERIFY_EMAIL_MAX_REQUESTS_PER_WINDOW, VERIFY_EMAIL_REQUEST_WINDOW)) {
            return ConfirmEmailCodeResult.rateLimited();
        }

        Optional<OtpCodeEntity> otpOpt = otpCodeRepository
                .findTopByEmailIgnoreCaseAndUsedFalseOrderByCreatedAtDesc(normalizedEmail);
        if (otpOpt.isEmpty()) {
            return ConfirmEmailCodeResult.invalid();
        }

        OtpCodeEntity otpCode = otpOpt.get();
        if (otpCode.isUsed() || otpService.isExpired(otpCode) || otpCode.getAttempts() >= otpMaxAttempts) {
            return ConfirmEmailCodeResult.invalid();
        }

        if (!passwordEncoder.matches(submittedCode, otpCode.getCodeHash())) {
            otpService.recordFailedAttempt(otpCode);
            otpCodeRepository.save(otpCode);
            return ConfirmEmailCodeResult.invalid();
        }

        otpService.markUsed(otpCode);
        otpCodeRepository.save(otpCode);
        return ConfirmEmailCodeResult.ok();
    }

    /**
     * Verifies a newly registered account's email with its OTP code, marking it verified
     * and issuing a JWT on success.
     *
     * @param email         the email to verify
     * @param submittedCode the 6-digit code submitted by the caller
     * @return {@link VerifyEmailResult} carrying a JWT on success, or a failure result otherwise
     */
    @Transactional
    public VerifyEmailResult verifyEmail(String email, String submittedCode) {
        String normalizedEmail = email.trim().toLowerCase();

        if (!rateLimiter.allow(normalizedEmail, VERIFY_EMAIL_MAX_REQUESTS_PER_WINDOW, VERIFY_EMAIL_REQUEST_WINDOW)) {
            return VerifyEmailResult.rateLimited();
        }

        Optional<OtpCodeEntity> otpOpt = otpCodeRepository
                .findTopByEmailIgnoreCaseAndUsedFalseOrderByCreatedAtDesc(normalizedEmail);
        if (otpOpt.isEmpty()) {
            return VerifyEmailResult.invalid();
        }

        OtpCodeEntity otpCode = otpOpt.get();
        if (otpCode.isUsed() || otpService.isExpired(otpCode) || otpCode.getAttempts() >= otpMaxAttempts) {
            return VerifyEmailResult.invalid();
        }

        if (!passwordEncoder.matches(submittedCode, otpCode.getCodeHash())) {
            otpService.recordFailedAttempt(otpCode);
            otpCodeRepository.save(otpCode);
            return VerifyEmailResult.invalid();
        }

        otpService.markUsed(otpCode);
        otpCodeRepository.save(otpCode);

        UserEntity user = userRepository.findByEmailIgnoreCase(normalizedEmail).orElse(null);
        if (user == null) {
            return VerifyEmailResult.invalid();
        }
        user.setVerified(true);
        userRepository.save(user);

        return VerifyEmailResult.success(jwtService.generateToken(user.getEmail(),user.getSessionVersion()));
    }

    /**
     * Authenticates a user by email or mobile number and password.
     *
     * @param identifier the email or mobile number to look up
     * @param password   the submitted password
     * @return {@link LoginResult} carrying a JWT on success, an unverified-account result,
     *         an invalid-credentials result, or a rate-limited result
     */
    public LoginResult login(String identifier, String password) {
        return login(identifier, password, null);
    }

    /**
     * Authenticates a user and applies the account rules: a per-identifier and per-address rate limit, a 15-minute
     * lockout after 5 wrong passwords in a row, and refusal of disabled accounts. Failures are written to the audit
     * log (without the identifier or the password).
     *
     * @param identifier the email or mobile number to look up
     * @param password   the submitted password
     * @param ipAddress  the caller's address, for the rate limit and the audit log (may be null)
     * @return the login outcome
     */
    public LoginResult login(String identifier, String password, String ipAddress) {
        String normalizedIdentifier = identifier.trim();

        if (!rateLimiter.allow(normalizedIdentifier.toLowerCase(), LOGIN_MAX_REQUESTS_PER_WINDOW, LOGIN_REQUEST_WINDOW)
                || (ipAddress != null
                && !rateLimiter.allow("login-ip:" + ipAddress, LOGIN_MAX_REQUESTS_PER_IP, LOGIN_REQUEST_WINDOW))) {
            return LoginResult.rateLimited();
        }

        Optional<UserEntity> userOpt = findByIdentifier(normalizedIdentifier);
        if (userOpt.isEmpty()) {
            auditService.recordIndependently(null, "LOGIN_FAILED", null, "unknown account", ipAddress);
            return LoginResult.invalidCredentials();
        }

        UserEntity user = userOpt.get();
        Instant now = Instant.now();
        if (user.getLockedUntil() != null && user.getLockedUntil().isAfter(now)) {
            auditService.recordIndependently(user.getId(), "LOGIN_BLOCKED_LOCKED", user.getId(), "account locked", ipAddress);
            return LoginResult.locked();
        }

        if (user.getPasswordHash() == null || !passwordEncoder.matches(password, user.getPasswordHash())) {
            int attempts = user.getFailedLoginAttempts() + 1;
            if (attempts >= MAX_FAILED_ATTEMPTS) {
                user.setFailedLoginAttempts(0);
                user.setLockedUntil(now.plus(LOCKOUT_DURATION));
                userRepository.save(user);
                auditService.recordIndependently(user.getId(), "ACCOUNT_LOCKED", user.getId(),
                        "locked after repeated wrong passwords", ipAddress);
                return LoginResult.locked();
            }
            user.setFailedLoginAttempts(attempts);
            userRepository.save(user);
            auditService.recordIndependently(user.getId(), "LOGIN_FAILED", user.getId(), "wrong password", ipAddress);
            return LoginResult.invalidCredentials();
        }

        if (!user.isEnabled()) {
            auditService.recordIndependently(user.getId(), "LOGIN_BLOCKED_DISABLED", user.getId(), "account disabled", ipAddress);
            return LoginResult.disabled();
        }

        if (user.getFailedLoginAttempts() != 0 || user.getLockedUntil() != null) {
            user.setFailedLoginAttempts(0);
            user.setLockedUntil(null);
            userRepository.save(user);
        }

        if (!user.isVerified()) {
            return LoginResult.unverified();
        }

        if (user.getTempPasswordExpiresAt()!=null && !user.getTempPasswordExpiresAt().isAfter(Instant.now()))
            return LoginResult.invalidCredentials();
        user.setLastLoginAt(Instant.now());
        userRepository.save(user);
        return LoginResult.success(jwtService.generateToken(user.getEmail(),user.getSessionVersion()), user.isMustChangePassword(),
                user.getRole().name());
    }

    /**
     * Sets a new password for a signed-in user after checking the current one, and clears the
     * "must change password" flag.
     *
     * @param email           the signed-in user's email
     * @param currentPassword the password they are changing from
     * @param newPassword     the new password (at least 10 characters with letters and numbers)
     * @param ipAddress       the caller's address, for the audit log
     * @return the outcome
     */
    @Transactional
    public ChangePasswordOutcome changePassword(String email, String currentPassword, String newPassword, String ipAddress) {
        UserEntity user = userRepository.findByEmailIgnoreCase(email).orElse(null);
        if (user == null || user.getPasswordHash() == null
                || !passwordEncoder.matches(currentPassword, user.getPasswordHash())) {
            return ChangePasswordOutcome.WRONG_CURRENT;
        }
        if (!PasswordRules.isValid(newPassword)) {
            return ChangePasswordOutcome.WEAK;
        }
        if (passwordEncoder.matches(newPassword, user.getPasswordHash())) {
            return ChangePasswordOutcome.SAME_AS_CURRENT;
        }
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        user.setMustChangePassword(false);
        user.setTempPasswordExpiresAt(null);
        userRepository.save(user);
        auditService.record(user.getId(), "PASSWORD_CHANGED", user.getId(), null, ipAddress);
        return ChangePasswordOutcome.CHANGED;
    }

    /** Result of {@link #changePassword}. */
    public enum ChangePasswordOutcome {
        CHANGED, WRONG_CURRENT, WEAK, SAME_AS_CURRENT
    }

    /**
     * Initiates a password reset for the given identifier. Always succeeds from the caller's
     * perspective regardless of whether the identifier matches an account.
     *
     * @param identifier the email or mobile number to look up
     * @return true if the request was rate-limited, false otherwise
     */
    @Transactional
    public boolean forgotPassword(String identifier) {
        String normalizedIdentifier = identifier.trim();

        if (!rateLimiter.allow("forgot:" + normalizedIdentifier.toLowerCase(),
                FORGOT_PASSWORD_MAX_REQUESTS_PER_WINDOW, FORGOT_PASSWORD_REQUEST_WINDOW)) {
            return true;
        }

        findByIdentifier(normalizedIdentifier).ifPresent(this::issueTemporaryPassword);
        return false;
    }

    private Optional<UserEntity> findByIdentifier(String identifier) {
        Optional<UserEntity> byEmail = userRepository.findByEmailIgnoreCase(identifier);
        if (byEmail.isPresent()) {
            return byEmail;
        }
        return userRepository.findByPhoneNumber(identifier);
    }

    private void sendCode(String email) {
        String code = generateSixDigitCode();
        String codeHash = passwordEncoder.encode(code);
        Instant expiresAt = Instant.now().plus(otpExpirationMinutes, ChronoUnit.MINUTES);

        otpCodeRepository.save(OtpCodeEntity.builder()
                .email(email)
                .codeHash(codeHash)
                .expiresAt(expiresAt)
                .build());
        mailService.sendOtp(email, code);
    }

    private String generateSixDigitCode() {
        int code = 100000 + secureRandom.nextInt(900000);
        return String.valueOf(code);
    }

    /**
     * Replaces the account password with a one-time temporary password, forces a change at next login,
     * and emails the temporary password. The temporary password is never logged.
     */
    private void issueTemporaryPassword(UserEntity user) {
        String temporary = generateTemporaryPassword();
        user.setPasswordHash(passwordEncoder.encode(temporary));
        user.setMustChangePassword(true);
        user.setTempPasswordExpiresAt(Instant.now().plus(TEMP_PASSWORD_HOURS, ChronoUnit.HOURS));
        userRepository.save(user);
        auditService.record(user.getId(), "PASSWORD_RESET_TEMP_ISSUED", user.getId(), null, null);
        mailService.sendTemporaryPassword(user.getEmail(), temporary);
    }

    /** Random password that satisfies {@link PasswordRules} (at least one letter and one digit). */
    private String generateTemporaryPassword() {
        String alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
        while (true) {
            StringBuilder sb = new StringBuilder(TEMP_PASSWORD_LENGTH);
            for (int i = 0; i < TEMP_PASSWORD_LENGTH; i++) {
                sb.append(alphabet.charAt(secureRandom.nextInt(alphabet.length())));
            }
            String candidate = sb.toString();
            if (PasswordRules.isValid(candidate)) {
                return candidate;
            }
        }
    }
}
