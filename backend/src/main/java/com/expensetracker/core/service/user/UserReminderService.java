package com.expensetracker.core.service.user;

import com.expensetracker.core.service.auth.OtpRequestResult;
import com.expensetracker.core.service.auth.OtpService;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.repository.user.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Service layer for the authenticated user's reminder settings: toggling email reminders,
 * choosing a reminder time, and proving ownership of a reminder-email address via OTP.
 */
@Service
public class UserReminderService {

    private final UserRepository userRepository;
    private final OtpService otpService;

    public UserReminderService(UserRepository userRepository, OtpService otpService) {
        this.userRepository = userRepository;
        this.otpService = otpService;
    }

    /**
     * Updates the user's emailReminder flag and reminderTime. Rejects turning emailReminder on
     * unless the user already has a verified reminder-email address.
     *
     * @param user          the authenticated user
     * @param emailReminder the requested emailReminder flag
     * @param reminderTime  the requested reminder time (HH:mm)
     * @return {@link UpdateReminderResult} indicating success or that the email isn't verified yet
     */
    @Transactional
    public UpdateReminderResult updateReminder(UserEntity user, boolean emailReminder, String reminderTime) {
        if (emailReminder && !user.isReminderEmailVerified()) {
            return UpdateReminderResult.rejectedEmailNotVerified();
        }
        user.setEmailReminder(emailReminder);
        user.setReminderTime(reminderTime);
        userRepository.save(user);
        return UpdateReminderResult.ok();
    }

    /**
     * Sends an ownership-verification code to the given candidate reminder-email address.
     *
     * @param email the candidate address
     * @return the generic {@link OtpRequestResult} (sent, or rate-limited)
     */
    public OtpRequestResult requestReminderEmailCode(String email) {
        return otpService.requestOtp(email);
    }

    /**
     * Confirms ownership of the candidate reminder-email address with its OTP code, and on
     * success records it as the user's verified reminder email.
     *
     * @param user          the authenticated user
     * @param email         the candidate address
     * @param submittedCode the 6-digit code submitted by the caller
     * @return true if the code was valid and the address is now verified for this user
     */
    @Transactional
    public boolean confirmReminderEmail(UserEntity user, String email, String submittedCode) {
        boolean verified = otpService.verifyCodeOwnershipOnly(email, submittedCode);
        if (!verified) {
            return false;
        }
        String normalizedEmail = email.trim().toLowerCase();
        // Switching to a different address turns reminders off until the user re-enables them.
        if (user.getReminderEmail() != null && !user.getReminderEmail().equalsIgnoreCase(normalizedEmail)) {
            user.setEmailReminder(false);
        }
        user.setReminderEmail(normalizedEmail);
        user.setReminderEmailVerified(true);
        userRepository.save(user);
        return true;
    }
}
