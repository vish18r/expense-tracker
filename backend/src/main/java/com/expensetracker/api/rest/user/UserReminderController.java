package com.expensetracker.api.rest.user;

import com.expensetracker.api.rest.auth.dto.MessageResponse;
import com.expensetracker.api.rest.user.dto.RequestReminderEmailRequest;
import com.expensetracker.api.rest.user.dto.ReminderSettingsResponse;
import com.expensetracker.api.rest.user.dto.UpdateReminderRequest;
import com.expensetracker.api.rest.user.dto.VerifyReminderEmailRequest;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import com.expensetracker.core.service.auth.OtpRequestResult;
import com.expensetracker.core.service.auth.OtpService;
import com.expensetracker.core.service.user.UpdateReminderResult;
import com.expensetracker.core.service.user.UserReminderService;
import com.expensetracker.domain.entity.user.UserEntity;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST controller for the authenticated user's reminder settings and reminder-email
 * ownership verification. Every endpoint here requires a valid JWT (not in the public
 * allow-list in {@code SecurityConfig}).
 */
@RestController
@RequestMapping("/api/me")
public class UserReminderController {

    private static final String GENERIC_RATE_LIMITED_MESSAGE = "Too many requests. Please try again later.";

    private final CurrentUserResolver currentUserResolver;
    private final UserReminderService userReminderService;

    public UserReminderController(CurrentUserResolver currentUserResolver, UserReminderService userReminderService) {
        this.currentUserResolver = currentUserResolver;
        this.userReminderService = userReminderService;
    }

    @GetMapping("/reminder")
    public ResponseEntity<ReminderSettingsResponse> getReminder(Authentication authentication) {
        UserEntity user = currentUserResolver.resolve(authentication);
        return ResponseEntity.ok(ReminderSettingsResponse.from(user));
    }

    @PutMapping("/reminder")
    public ResponseEntity<?> updateReminder(Authentication authentication, @Valid @RequestBody UpdateReminderRequest request) {
        UserEntity user = currentUserResolver.resolve(authentication);
        UpdateReminderResult result = userReminderService.updateReminder(user, request.emailReminder(), request.reminderTime());

        if (result.emailNotVerified()) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(new MessageResponse("Verify your reminder email before turning this on."));
        }
        return ResponseEntity.ok(ReminderSettingsResponse.from(user));
    }

    @PostMapping("/reminder-email/request")
    public ResponseEntity<MessageResponse> requestReminderEmailCode(@Valid @RequestBody RequestReminderEmailRequest request) {
        OtpRequestResult result = userReminderService.requestReminderEmailCode(request.email());

        if (result.isRateLimited()) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).body(new MessageResponse(GENERIC_RATE_LIMITED_MESSAGE));
        }
        return ResponseEntity.ok(new MessageResponse(OtpService.GENERIC_SUCCESS_MESSAGE));
    }

    @PostMapping("/reminder-email/verify")
    public ResponseEntity<?> verifyReminderEmail(Authentication authentication, @Valid @RequestBody VerifyReminderEmailRequest request) {
        UserEntity user = currentUserResolver.resolve(authentication);
        boolean verified = userReminderService.confirmReminderEmail(user, request.email(), request.code());

        if (!verified) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(new MessageResponse("Invalid or expired code."));
        }
        return ResponseEntity.ok(ReminderSettingsResponse.from(user));
    }
}
