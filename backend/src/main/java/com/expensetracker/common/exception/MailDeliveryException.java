package com.expensetracker.common.exception;


import com.expensetracker.core.service.mail.MailService;
/**
 * Thrown when an OTP email could not be delivered. The message is always a friendly,
 * user-facing one; technical details are logged separately by {@link MailService}, never
 * including the OTP code or any credential.
 */
public class MailDeliveryException extends RuntimeException {

    public MailDeliveryException(String message, Throwable cause) {
        super(message, cause);
    }
}
