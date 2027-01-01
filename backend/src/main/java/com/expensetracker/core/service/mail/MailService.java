package com.expensetracker.core.service.mail;


import com.expensetracker.common.exception.MailDeliveryException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.Year;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;

/**
 * Service responsible for delivering OTP codes by email via Brevo's transactional email
 * HTTP API, falling back to console logging when no API key is configured. HTTP (443) is
 * used instead of SMTP because several hosts (e.g. Render's free tier) block outbound SMTP
 * ports entirely.
 */
@Service
public class MailService {

    private static final Logger log = LoggerFactory.getLogger(MailService.class);
    static final String APP_NAME = "MoneyLife";
    private static final String SUBJECT = "Your " + APP_NAME + " verification code";
    private static final String FRIENDLY_SEND_FAILURE_MESSAGE = "We couldn't send the code. Please try again.";
    private static final String BREVO_SEND_URL = "https://api.brevo.com/v3/smtp/email";

    /** Hosted on the app's own (public) GitHub repo -- email clients can't read files on the phone. */
    @Value("${APP_LOGO_URL:}") private String logo;
    @Value("${APP_DEEP_LINK:}") private String deepLink;
    @Value("${app.otp.expiration-minutes:5}") private int minutes = 5;
    private final RestClient restClient;
    private final String fromAddress;
    private final String apiKey;
    private final boolean mailConfigured;


    /**
     * Creates the service, determining whether mail sending is configured from the given API key.
     *
     * @param restClient  the HTTP client used to call Brevo's API when mail is configured
     * @param fromAddress the "from" address used on outgoing emails
     * @param apiKey      the Brevo API key, or blank/null if mail is not configured
     */
    public MailService(RestClient.Builder restClient,
                        @Value("${app.mail.from}") String fromAddress,
                        @Value("${app.mail.brevo-api-key:}") String apiKey) {
        this.restClient = restClient.build();
        this.fromAddress = fromAddress;
        this.apiKey = apiKey;
        this.mailConfigured = apiKey != null && !apiKey.isBlank();

    }

    public boolean hasBrevoKey() {
        return mailConfigured;
    }

    public void sendTransactional(String toEmail, String subject, String plainText, String html) {
        if (!mailConfigured || fromAddress.isBlank()) throw new IllegalStateException("Email is not configured");
        Map<String, Object> body = Map.of(
                "sender", Map.of("email", fromAddress, "name", APP_NAME),
                "to", List.of(Map.of("email", toEmail)),
                "subject", subject,
                "htmlContent", html,
                "textContent", plainText
        );

        restClient.post()
                    .uri(BREVO_SEND_URL)
                    .header("api-key", apiKey)
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .body(body)
                    .retrieve()
                    .toBodilessEntity();
    }

    /** Emails a temporary password. The user must change it at their next login. Never logs the password. */
    public void sendTemporaryPassword(String toEmail, String temporaryPassword) {
        if (!mailConfigured) {
            log.warn("BREVO_API_KEY is not configured; email sending is disabled. No temporary password was delivered.");
            return;
        }

        String subject = "Your " + APP_NAME + " temporary password";
        String detail = "Sign in with this temporary password, then set a new one when the app asks. "
                + "It expires in 24 hours. If you didn't request this, change your password right away.";
        String plainText = "Your temporary password is " + temporaryPassword + ". " + detail;
        String html = com.expensetracker.MailLayout.render(logo, subject, "Your temporary password",
                temporaryPassword, detail, "", "");

        try {
            sendTransactional(toEmail, subject, plainText, html);
        } catch (RestClientException e) {
            log.error("Failed to send temporary password email to a recipient: {}", e.getClass().getSimpleName());
            throw new MailDeliveryException(FRIENDLY_SEND_FAILURE_MESSAGE, e);
        }
    }

    public void sendOtp(String toEmail, String otpCode) {
        if (!mailConfigured) {
            log.warn("BREVO_API_KEY is not configured; email sending is disabled. No code was delivered.");
            return;
        }

        String detail = "Valid for " + minutes + " minutes. If you didn't request this, ignore this email.";
        String plainText = "Your code is " + otpCode + ". " + detail;
        String html = com.expensetracker.MailLayout.render(logo,SUBJECT,"Your verification code",otpCode,detail,"","");

        try {
            sendTransactional(toEmail, SUBJECT, plainText, html);
        } catch (RestClientException e) {
            log.error("Failed to send OTP email to a recipient: {}", e.getClass().getSimpleName());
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

    /**
     * Sends the single confirmation that an account and its data were deleted. The message contains nothing else.
     * Never throws and never logs the address: the deletion has already been committed and must not be undone by a
     * mail problem.
     *
     * @param toEmail the account's old email address
     */
    public void sendAccountDeletedEmail(String toEmail) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        if (!mailConfigured) {
            log.info("Mail is not configured; skipping the account-deleted confirmation email.");
            return;
        }
        String text = "Your " + APP_NAME + " account and data were deleted.";
        Map<String, Object> body = Map.of(
                "sender", Map.of("email", fromAddress, "name", APP_NAME),
                "to", List.of(Map.of("email", toEmail)),
                "subject", "Your " + APP_NAME + " account was deleted",
                "htmlContent", com.expensetracker.MailLayout.render(logo,"Account deleted",text,"","","",""),
                "textContent", text
        );
        try {
            restClient.post()
                    .uri(BREVO_SEND_URL)
                    .header("api-key", apiKey)
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .body(body)
                    .retrieve()
                    .toBodilessEntity();
        } catch (RuntimeException e) {
            log.warn("The account-deleted confirmation email could not be sent ({}).", e.getClass().getSimpleName());
        }
    }

    /**
     * Sends the daily "log today's expenses" reminder email using the daily-reminder.html
     * template with a plain-text version. Delivery is skipped when mail is unavailable.
     *
     * @param toEmail   the verified reminder-email address to send to
     * @param firstName the recipient's first name (falls back to a generic greeting if blank)
     * @param today     today's date (in the job's timezone), shown in the email body
     * @throws MailDeliveryException with a friendly message if sending fails
     */
    public void sendDailyReminderEmail(String toEmail, String firstName, LocalDate today) {
        String subject = "Don't forget today's expenses";
        String greetingName = (firstName == null || firstName.isBlank()) ? "there" : firstName;
        String todayDate = today.format(DateTimeFormatter.ofPattern("MMMM d, yyyy"));

        String html = com.expensetracker.MailLayout.render(logo,subject,"Hi "+greetingName+
            ", add your expenses for "+todayDate+".","","Keep your monthly summary up to date.",deepLink,"Add today's entries");

        String plainText = "Hi " + greetingName + ",\n\n"
                + "You haven't logged any expenses for " + todayDate + " yet. Taking 30 seconds now keeps your "
                + "monthly summary accurate and helps you spot where your money goes.\n\n"
                + "Add today's expenses: open the " + APP_NAME + " app.\n\n"
                + "Quick tip: log expenses the same day, while they're fresh.\n\n"
                + "You're receiving this because daily email reminders are turned on in your " + APP_NAME + " settings.";

        if (!mailConfigured) {
            log.warn("BREVO_API_KEY is not configured; email sending is disabled. Skipping reminder email.");
            return;
        }

        Map<String, Object> body = Map.of(
                "sender", Map.of("email", fromAddress, "name", APP_NAME),
                "to", List.of(Map.of("email", toEmail)),
                "subject", subject,
                "htmlContent", html,
                "textContent", plainText
        );

        try {
            restClient.post()
                    .uri(BREVO_SEND_URL)
                    .header("api-key", apiKey)
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .body(body)
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientException e) {
            log.error("Failed to send daily reminder email: {}", e.getClass().getSimpleName());
            throw new MailDeliveryException(FRIENDLY_SEND_FAILURE_MESSAGE, e);
        }
    }
}
