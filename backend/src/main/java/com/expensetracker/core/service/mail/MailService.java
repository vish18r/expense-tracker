package com.expensetracker.core.service.mail;


import com.expensetracker.common.exception.MailDeliveryException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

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
}
