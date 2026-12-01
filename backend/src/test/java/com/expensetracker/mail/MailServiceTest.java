package com.expensetracker.mail;


import com.expensetracker.common.exception.MailDeliveryException;
import com.expensetracker.core.service.mail.MailService;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mail.javamail.JavaMailSender;

import java.util.Properties;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Unit tests for {@link MailService} covering a successful send (correct recipient and
 * subject) and a friendly error on SMTP failure, using a mocked {@link JavaMailSender}.
 */
@ExtendWith(MockitoExtension.class)
class MailServiceTest {

    @Mock
    private JavaMailSender mailSender;

    private MailService mailService;

    @BeforeEach
    void setUp() {
        mailService = new MailService(mailSender, "no-reply@expensetracker.local", "smtp.gmail.com");
    }

    /**
     * Verifies that a configured send creates a MIME message addressed to the given recipient
     * with the expected subject, and hands it to the mail sender.
     */
    @Test
    void sendOtpSendsEmailWithCorrectRecipientAndSubject() throws Exception {
        MimeMessage mimeMessage = new MimeMessage(Session.getInstance(new Properties()));
        when(mailSender.createMimeMessage()).thenReturn(mimeMessage);

        mailService.sendOtp("recipient@example.com", "654321");

        verify(mailSender).send(mimeMessage);
        assertEquals("recipient@example.com", mimeMessage.getAllRecipients()[0].toString());
        assertEquals("Your Expense Tracker verification code", mimeMessage.getSubject());
    }

    /**
     * Verifies that an SMTP failure is translated into a friendly {@link MailDeliveryException},
     * never exposing the underlying technical error to the caller.
     */
    @Test
    void sendOtpThrowsFriendlyErrorOnSendFailure() {
        MimeMessage mimeMessage = new MimeMessage(Session.getInstance(new Properties()));
        when(mailSender.createMimeMessage()).thenReturn(mimeMessage);
        doThrow(new RuntimeException("SMTP connection refused")).when(mailSender).send(any(MimeMessage.class));

        MailDeliveryException exception = assertThrows(MailDeliveryException.class,
                () -> mailService.sendOtp("recipient@example.com", "654321"));

        assertEquals("We couldn't send the code. Please try again.", exception.getMessage());
        assertTrue(exception.getCause().getMessage().contains("SMTP connection refused"));
    }
}
