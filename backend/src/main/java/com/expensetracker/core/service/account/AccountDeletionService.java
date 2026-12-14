package com.expensetracker.core.service.account;

import com.expensetracker.common.exception.AccountDeletionException;
import com.expensetracker.common.util.RateLimiter;
import com.expensetracker.core.service.mail.MailService;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.repository.user.UserRepository;
import java.time.Duration;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;

/**
 * Checks who is asking (password, confirmation text, rate limit) and then hands the actual deletion to
 * {@link AccountPurger}, which runs it as one transaction. The confirmation email is sent only after that
 * transaction has committed.
 */
@Service
public class AccountDeletionService {

    private static final Logger log = LoggerFactory.getLogger(AccountDeletionService.class);

    static final String CONFIRM_TEXT = "DELETE";
    static final int MAX_REASON_LENGTH = 300;

    private final UserRepository userRepository;
    private final AccountPurger purger;
    private final MailService mailService;
    private final RateLimiter rateLimiter;
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    public AccountDeletionService(UserRepository userRepository, AccountPurger purger,
                                  MailService mailService, RateLimiter rateLimiter) {
        this.userRepository = userRepository;
        this.purger = purger;
        this.mailService = mailService;
        this.rateLimiter = rateLimiter;
    }

    /** A user deleting their own account. */
    public void deleteOwnAccount(UUID userId, String currentPassword, String confirm) {
        if (!rateLimiter.allow("delete-account:" + userId, 3, Duration.ofHours(1))) {
            throw new AccountDeletionException(HttpStatus.TOO_MANY_REQUESTS,
                    "Too many attempts. Please try again in an hour.");
        }
        if (!CONFIRM_TEXT.equals(confirm)) {
            throw new AccountDeletionException(HttpStatus.BAD_REQUEST, "Type DELETE to confirm.");
        }
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new AccountDeletionException(HttpStatus.UNAUTHORIZED, "Account not found."));
        requirePassword(user, currentPassword);

        AccountPurger.PurgeResult result = runPurge(userId, null, null, null);
        mailService.sendAccountDeletedEmail(result.email());
    }

    /** A super admin deleting another user (typically a staff member). */
    public void deleteUserByAdmin(UserEntity admin, UUID targetId, String adminPassword, String reason, String ip) {
        if (!rateLimiter.allow("admin-delete-user:" + admin.getId(), 10, Duration.ofHours(1))) {
            throw new AccountDeletionException(HttpStatus.TOO_MANY_REQUESTS,
                    "Too many attempts. Please try again in an hour.");
        }
        String cleanReason = reason == null ? "" : reason.trim();
        if (cleanReason.isEmpty()) {
            throw new AccountDeletionException(HttpStatus.BAD_REQUEST, "A reason is required.");
        }
        if (cleanReason.length() > MAX_REASON_LENGTH) {
            throw new AccountDeletionException(HttpStatus.BAD_REQUEST, "The reason is too long.");
        }
        if (admin.getId().equals(targetId)) {
            throw new AccountDeletionException(HttpStatus.BAD_REQUEST,
                    "Use Delete account in Settings to delete your own account.");
        }
        requirePassword(admin, adminPassword);
        if (userRepository.findById(targetId).isEmpty()) {
            throw new AccountDeletionException(HttpStatus.NOT_FOUND, "User not found");
        }

        AccountPurger.PurgeResult result = runPurge(targetId, admin.getId(), cleanReason, ip);
        mailService.sendAccountDeletedEmail(result.email());
    }

    private void requirePassword(UserEntity user, String password) {
        if (user.getPasswordHash() == null || user.getPasswordHash().isBlank()) {
            throw new AccountDeletionException(HttpStatus.CONFLICT,
                    "This account has no password yet. Use Forgot password to set one, then try again.");
        }
        if (password == null || password.isBlank() || !passwordEncoder.matches(password, user.getPasswordHash())) {
            throw new AccountDeletionException(HttpStatus.FORBIDDEN, "Wrong password");
        }
    }

    private AccountPurger.PurgeResult runPurge(UUID userId, UUID adminId, String reason, String ip) {
        try {
            return purger.purge(userId, adminId, reason, ip);
        } catch (AccountDeletionException e) {
            throw e;
        } catch (RuntimeException e) {
            log.error("Account deletion failed and was rolled back ({})", e.getClass().getSimpleName());
            throw new AccountDeletionException(HttpStatus.INTERNAL_SERVER_ERROR,
                    "We couldn't delete your account. Nothing was deleted. Please try again.");
        }
    }
}
