package com.expensetracker.common.exception;

import com.expensetracker.api.rest.auth.dto.MessageResponse;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Global exception handler translating validation failures into a clear, structured error response.
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    /**
     * Converts bean validation failures into a 400 response listing each invalid field.
     *
     * @param ex the validation exception thrown by Spring for an invalid {@code @RequestBody}
     * @return 400 with a message and a map of field name to validation error
     */
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, Object>> handleValidation(MethodArgumentNotValidException ex) {
        Map<String, String> fieldErrors = new LinkedHashMap<>();
        ex.getBindingResult().getFieldErrors().forEach(
                error -> fieldErrors.put(error.getField(), error.getDefaultMessage())
        );

        // The first failing field's own message, so the app can show exactly what to fix.
        String firstMessage = fieldErrors.values().stream().findFirst().orElse("Validation failed");
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("message", firstMessage);
        body.put("errors", fieldErrors);

        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(body);
    }

    /**
     * Converts a mail delivery failure into a 502 response with a friendly message, never
     * exposing technical details or the OTP code.
     *
     * @param ex the mail delivery failure
     * @return 502 with a friendly message
     */
    /** Delete-account refusals and failures: always a JSON {@code {"message": ...}} the app can show as it is. */
    @ExceptionHandler(AccountDeletionException.class)
    public ResponseEntity<MessageResponse> handleAccountDeletion(AccountDeletionException ex) {
        return ResponseEntity.status(ex.status()).body(new MessageResponse(ex.getMessage()));
    }

    @ExceptionHandler(MailDeliveryException.class)
    public ResponseEntity<MessageResponse> handleMailDeliveryFailure(MailDeliveryException ex) {
        return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(new MessageResponse(ex.getMessage()));
    }
}
