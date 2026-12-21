package com.expensetracker.core.service.reminder;

import com.expensetracker.core.service.mail.MailService;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.repository.transaction.TransactionRepository;
import com.expensetracker.domain.repository.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.ZoneId;

/**
 * Daily job that emails a "log today's expenses" reminder, once per user per day, to users who
 * have email reminders turned on with a verified reminder-email address and no transactions
 * logged for today yet.
 * <p>
 * Runs once a day at 18:00 (6 PM) India time; the per-user {@code reminderTime} field is stored
 * for parity with the phone's local notification time but doesn't vary when this single job
 * fires -- a per-user cron schedule is out of scope here, and a single fixed daily run is the
 * simplest option that satisfies "at most one email per user per day".
 */
@Component
public class DailyReminderJob {

    private static final Logger log = LoggerFactory.getLogger(DailyReminderJob.class);
    private static final ZoneId INDIA_ZONE = ZoneId.of("Asia/Kolkata");

    private final UserRepository userRepository;
    private final TransactionRepository transactionRepository;
    private final MailService mailService;

    public DailyReminderJob(UserRepository userRepository, TransactionRepository transactionRepository, MailService mailService) {
        this.userRepository = userRepository;
        this.transactionRepository = transactionRepository;
        this.mailService = mailService;
    }

    @Scheduled(cron = "0 0 18 * * *", zone = "Asia/Kolkata")
    public void run() {
        LocalDate today = LocalDate.now(INDIA_ZONE);

        for (UserEntity user : userRepository.findByEmailReminderTrueAndReminderEmailVerifiedTrue()) {
            try {
                boolean alreadyLoggedToday = transactionRepository
                        .existsByUserIdAndDeletedFalseAndTransactionDate(user.getId(), today);
                if (alreadyLoggedToday) {
                    continue;
                }
                mailService.sendDailyReminderEmail(user.getReminderEmail(), user.getFirstName(), today);
            } catch (Exception e) {
                // Never log the email address or any other personal data -- user id only.
                log.error("Failed to send daily reminder email for user {}: {}", user.getId(), e.getClass().getSimpleName());
            }
        }
    }
}
