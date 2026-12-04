package com.expensetracker.reminder;


import com.expensetracker.common.exception.MailDeliveryException;
import com.expensetracker.core.service.mail.MailService;
import com.expensetracker.core.service.reminder.DailyReminderJob;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.repository.transaction.TransactionRepository;
import com.expensetracker.domain.repository.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Unit tests for {@link DailyReminderJob} covering the "no transactions today" send rule,
 * the "already logged today" skip, that only opted-in verified users are even considered
 * (via the repository query, so an opted-out user is never fetched in the first place), that
 * the job uses the user's reminderEmail (not their login email), and that one user's mail
 * failure doesn't stop the run for the others.
 */
@ExtendWith(MockitoExtension.class)
class DailyReminderJobTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private TransactionRepository transactionRepository;
    @Mock
    private MailService mailService;

    private DailyReminderJob job;

    @BeforeEach
    void setUp() {
        job = new DailyReminderJob(userRepository, transactionRepository, mailService);
    }

    private UserEntity userWithReminderEmail(String loginEmail, String reminderEmail) {
        UserEntity user = UserEntity.builder().email(loginEmail).build();
        user.setReminderEmail(reminderEmail);
        user.setReminderEmailVerified(true);
        user.setEmailReminder(true);
        return user;
    }

    /**
     * A user with no transactions today gets exactly one email, sent to their reminderEmail
     * (not their login email).
     */
    @Test
    void userWithNoTransactionsTodayGetsOneEmailToReminderEmail() {
        UserEntity user = userWithReminderEmail("login@example.com", "reminder@example.com");
        when(userRepository.findByEmailReminderTrueAndReminderEmailVerifiedTrue()).thenReturn(List.of(user));
        when(transactionRepository.existsByUserIdAndDeletedFalseAndTransactionDate(eq(user.getId()), any(LocalDate.class)))
                .thenReturn(false);

        job.run();

        verify(mailService).sendDailyReminderEmail(eq("reminder@example.com"), any(), any());
        verify(mailService, never()).sendDailyReminderEmail(eq("login@example.com"), any(), any());
    }

    /**
     * A user who already has a transaction today gets no email.
     */
    @Test
    void userWithTransactionTodayGetsNoEmail() {
        UserEntity user = userWithReminderEmail("login2@example.com", "reminder2@example.com");
        when(userRepository.findByEmailReminderTrueAndReminderEmailVerifiedTrue()).thenReturn(List.of(user));
        when(transactionRepository.existsByUserIdAndDeletedFalseAndTransactionDate(eq(user.getId()), any(LocalDate.class)))
                .thenReturn(true);

        job.run();

        verify(mailService, never()).sendDailyReminderEmail(anyString(), any(), any());
    }

    /**
     * A user with emailReminder off is never even fetched by the job's query, so they get no
     * email -- the repository method itself enforces this (findByEmailReminderTrueAnd...), which
     * this test exercises by returning an empty list for that user's scenario.
     */
    @Test
    void userWithEmailReminderOffGetsNoEmail() {
        when(userRepository.findByEmailReminderTrueAndReminderEmailVerifiedTrue()).thenReturn(List.of());

        job.run();

        verify(mailService, never()).sendDailyReminderEmail(anyString(), any(), any());
    }

    /**
     * A mail failure for one user doesn't stop the job from processing the rest.
     */
    @Test
    void mailFailureForOneUserDoesNotStopTheRunForOthers() {
        UserEntity failingUser = userWithReminderEmail("fail@example.com", "fail-reminder@example.com");
        UserEntity okUser = userWithReminderEmail("ok@example.com", "ok-reminder@example.com");
        when(userRepository.findByEmailReminderTrueAndReminderEmailVerifiedTrue())
                .thenReturn(List.of(failingUser, okUser));
        when(transactionRepository.existsByUserIdAndDeletedFalseAndTransactionDate(any(), any(LocalDate.class)))
                .thenReturn(false);
        doThrow(new MailDeliveryException("boom", new RuntimeException()))
                .when(mailService).sendDailyReminderEmail(eq("fail-reminder@example.com"), any(), any());

        job.run();

        verify(mailService).sendDailyReminderEmail(eq("fail-reminder@example.com"), any(), any());
        verify(mailService).sendDailyReminderEmail(eq("ok-reminder@example.com"), any(), any());
    }
}
