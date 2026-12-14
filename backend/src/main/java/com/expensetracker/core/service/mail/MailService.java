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
    private static final String SUBJECT = "Your Expense Tracker verification code";
    private static final String FRIENDLY_SEND_FAILURE_MESSAGE = "We couldn't send the code. Please try again.";
    private static final String BREVO_SEND_URL = "https://api.brevo.com/v3/smtp/email";

    /** Hosted on the app's own (public) GitHub repo -- email clients can't read files on the phone. */
    private static final String LOGO_URL = "https://raw.githubusercontent.com/vish18r/expense-tracker/main/mobile/assets/header-logo.png";
    /** The app's own registered deep-link scheme (see app.json's "scheme"), opened if the app is installed. */
    private static final String ADD_ENTRY_URL = "expensetracker://add";
    private static final String SETTINGS_URL = "expensetracker://settings";
    private static final String UNSUBSCRIBE_URL = "expensetracker://settings";

    private final RestClient restClient;
    private final String fromAddress;
    private final String apiKey;
    private final boolean mailConfigured;
    private final String dailyReminderTemplate;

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
        this.dailyReminderTemplate = readTemplate("templates/daily-reminder.html");
    }

    private static String readTemplate(String classpathLocation) {
        try {
            return new ClassPathResource(classpathLocation).getContentAsString(StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException("Could not load mail template: " + classpathLocation, e);
        }
    }

    /**
     * Sends an OTP code to the given email, or logs it to the console if mail is not configured.
     * The code itself is never logged when mail is configured (production path).
     *
     * @param toEmail the recipient email
     * @param otpCode the OTP code to deliver
     * @throws MailDeliveryException with a friendly message if sending fails
     */
    public void sendOtp(String toEmail, String otpCode) {
        if (!mailConfigured) {
            log.warn("BREVO_API_KEY is not configured; email sending is disabled. Printing OTP to console instead.");
            log.info("OTP for {}: {}", toEmail, otpCode);
            return;
        }

        String plainText = "Your code is " + otpCode + ". It expires in 5 minutes. "
                + "If you didn't request this, you can ignore this email.";
        String html = "<p>Your code is <strong>" + otpCode + "</strong>. It expires in 5 minutes.</p>"
                + "<p>If you didn't request this, you can ignore this email.</p>";

        Map<String, Object> body = Map.of(
                "sender", Map.of("email", fromAddress, "name", "Expense Tracker"),
                "to", List.of(Map.of("email", toEmail)),
                "subject", SUBJECT,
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
        String text = "Your Expense Tracker account and data were deleted.";
        Map<String, Object> body = Map.of(
                "sender", Map.of("email", fromAddress, "name", "Expense Tracker"),
                "to", List.of(Map.of("email", toEmail)),
                "subject", "Your Expense Tracker account was deleted",
                "htmlContent", "<p>" + text + "</p>",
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
     * template (plus a plain-text version), or logs it to the console if mail is not configured.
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

        String html = dailyReminderTemplate
                .replace("{{logoUrl}}", LOGO_URL)
                .replace("{{firstName}}", greetingName)
                .replace("{{todayDate}}", todayDate)
                .replace("{{addEntryUrl}}", ADD_ENTRY_URL)
                .replace("{{settingsUrl}}", SETTINGS_URL)
                .replace("{{unsubscribeUrl}}", UNSUBSCRIBE_URL)
                .replace("{{year}}", String.valueOf(Year.now().getValue()));

        String plainText = "Hi " + greetingName + ",\n\n"
                + "You haven't logged any expenses for " + todayDate + " yet. Taking 30 seconds now keeps your "
                + "monthly summary accurate and helps you spot where your money goes.\n\n"
                + "Add today's expenses: open the Expense Tracker app.\n\n"
                + "Quick tip: log expenses the same day, while they're fresh.\n\n"
                + "You're receiving this because daily email reminders are turned on in your Expense Tracker settings.";

        if (!mailConfigured) {
            log.warn("BREVO_API_KEY is not configured; email sending is disabled. Skipping reminder email.");
            return;
        }

        Map<String, Object> body = Map.of(
                "sender", Map.of("email", fromAddress, "name", "Expense Tracker"),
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
            log.error("Failed to send daily reminder email: {}", e.getMessage());
            throw new MailDeliveryException(FRIENDLY_SEND_FAILURE_MESSAGE, e);
        }
    }
}
