package com.expensetracker.core.service.mail;


import com.expensetracker.common.exception.MailDeliveryException;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

/**
 * Service responsible for delivering OTP codes by email, falling back to console logging
 * when no SMTP host is configured.
 */
@Service
public class MailService {

    private static final Logger log = LoggerFactory.getLogger(MailService.class);
    private static final String SUBJECT = "Your Expense Tracker verification code";
    private static final String FRIENDLY_SEND_FAILURE_MESSAGE = "We couldn't send the code. Please try again.";

    private final JavaMailSender mailSender;
    private final String fromAddress;
    private final boolean mailConfigured;

    /**
     * Creates the service, determining whether SMTP is configured from the given mail host.
     *
     * @param mailSender  the mail sender used when SMTP is configured
     * @param fromAddress the "from" address used on outgoing emails
     * @param mailHost    the configured SMTP host, or blank/null if mail is not configured
     */
    public MailService(JavaMailSender mailSender,
                        @Value("${app.mail.from}") String fromAddress,
                        @Value("${spring.mail.host}") String mailHost) {
        this.mailSender = mailSender;
        this.fromAddress = fromAddress;
        this.mailConfigured = mailHost != null && !mailHost.isBlank();
    }

    /**
     * Sends an OTP code to the given email, or logs it to the console if SMTP is not configured.
     * The code itself is never logged when SMTP is configured (production path).
     *
     * @param toEmail the recipient email
     * @param otpCode the OTP code to deliver
     * @throws MailDeliveryException with a friendly message if sending fails
     */
    public void sendOtp(String toEmail, String otpCode) {
        if (!mailConfigured) {
            log.warn("MAIL_HOST is not configured; email sending is disabled. Printing OTP to console instead.");
            log.info("OTP for {}: {}", toEmail, otpCode);
            return;
        }

        String plainText = "Your code is " + otpCode + ". It expires in 5 minutes. "
                + "If you didn't request this, you can ignore this email.";
        String html = "<p>Your code is <strong>" + otpCode + "</strong>. It expires in 5 minutes.</p>"
                + "<p>If you didn't request this, you can ignore this email.</p>";

        try {
            MimeMessage mimeMessage = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(mimeMessage, true, "UTF-8");
            helper.setFrom(fromAddress);
            helper.setTo(toEmail);
            helper.setSubject(SUBJECT);
            helper.setText(plainText, html);
            mailSender.send(mimeMessage);
        } catch (Exception e) {
            log.error("Failed to send OTP email to a recipient: {}", e.getMessage());
            throw new MailDeliveryException(FRIENDLY_SEND_FAILURE_MESSAGE, e);
        }
    }

    /**
     * Backward-compatible alias for {@link #sendOtp(String, String)}.
     *
     * @param toEmail the recipient email
     * @param otpCode the OTP code to deliver
     * @throws MailDeliveryException with a friendly message if sending fails
     */
    public void sendOtpEmail(String toEmail, String otpCode) {
        sendOtp(toEmail, otpCode);
    }
}
