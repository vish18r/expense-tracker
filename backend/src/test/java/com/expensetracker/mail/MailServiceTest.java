package com.expensetracker.mail;


import com.expensetracker.common.exception.MailDeliveryException;
import com.expensetracker.core.service.mail.MailService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.ResponseEntity;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

/**
 * Unit tests for {@link MailService} covering a successful send (correct recipient and
 * subject sent to Brevo's API) and a friendly error when that call fails, using mocked
 * {@link RestClient} request-building stages.
 */
@ExtendWith(MockitoExtension.class)
class MailServiceTest {

    @Mock
    private RestClient.Builder restClientBuilder;
    @Mock
    private RestClient restClient;
    @Mock
    private RestClient.RequestBodyUriSpec requestBodyUriSpec;
    @Mock
    private RestClient.RequestBodySpec requestBodySpec;
    @Mock
    private RestClient.ResponseSpec responseSpec;

    private MailService mailService;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        when(restClientBuilder.build()).thenReturn(restClient);
        when(restClient.post()).thenReturn(requestBodyUriSpec);
        when(requestBodyUriSpec.uri(anyString())).thenReturn(requestBodySpec);
        when(requestBodySpec.header(anyString(), any(String[].class))).thenReturn(requestBodySpec);
        when(requestBodySpec.body(any(Map.class))).thenReturn(requestBodySpec);
        when(requestBodySpec.retrieve()).thenReturn(responseSpec);

        mailService = new MailService(restClientBuilder, "no-reply@expensetracker.local", "fake-api-key");
    }

    /**
     * Verifies that a configured send posts a request body addressed to the given recipient
     * with the expected subject to Brevo's transactional email endpoint.
     */
    @Test
    @SuppressWarnings("unchecked")
    void sendOtpSendsEmailWithCorrectRecipientAndSubject() {
        mailService.sendOtp("recipient@example.com", "654321");

        ArgumentCaptor<Map<String, Object>> captor = ArgumentCaptor.forClass(Map.class);
        org.mockito.Mockito.verify(requestBodySpec).body(captor.capture());

        Map<String, Object> body = captor.getValue();
        assertEquals("Your Expense Tracker verification code", body.get("subject"));
        Map<String, Object> firstRecipient = (Map<String, Object>) ((Iterable<?>) body.get("to")).iterator().next();
        assertEquals("recipient@example.com", firstRecipient.get("email"));
    }

    /**
     * Verifies that a failure calling Brevo's API is translated into a friendly
     * {@link MailDeliveryException}, never exposing the underlying technical error to the caller.
     */
    @Test
    void sendOtpThrowsFriendlyErrorOnSendFailure() {
        when(responseSpec.toBodilessEntity()).thenThrow(new RestClientException("Connection refused"));

        MailDeliveryException exception = assertThrows(MailDeliveryException.class,
                () -> mailService.sendOtp("recipient@example.com", "654321"));

        assertEquals("We couldn't send the code. Please try again.", exception.getMessage());
        assertTrue(exception.getCause().getMessage().contains("Connection refused"));
    }
}
