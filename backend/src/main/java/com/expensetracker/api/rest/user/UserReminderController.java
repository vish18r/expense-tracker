package com.expensetracker.api.rest.user;

import com.expensetracker.api.rest.auth.dto.MessageResponse;
import com.expensetracker.api.rest.user.dto.RequestReminderEmailRequest;
import com.expensetracker.common.util.MessageUtil;
import com.expensetracker.api.rest.user.dto.ReminderSettingsResponse;
import com.expensetracker.api.rest.user.dto.UpdateReminderRequest;
import com.expensetracker.api.rest.user.dto.VerifyReminderEmailRequest;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import com.expensetracker.core.service.auth.OtpRequestResult;
import com.expensetracker.core.service.user.UpdateReminderResult;
import com.expensetracker.core.service.user.UserReminderService;
import com.expensetracker.domain.entity.user.UserEntity;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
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

    private static final Logger logger = LoggerFactory.getLogger(UserReminderController.class);

    private final CurrentUserResolver currentUserResolver;
    private final UserReminderService userReminderService;
    private final MessageUtil messageUtil;

    public UserReminderController(CurrentUserResolver currentUserResolver, UserReminderService userReminderService,
                                  MessageUtil messageUtil) {
        this.currentUserResolver = currentUserResolver;
        this.userReminderService = userReminderService;
        this.messageUtil = messageUtil;
    }

    @GetMapping(path = "/reminder",
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<ReminderSettingsResponse> getReminder(Authentication authentication) {
        logger.info("--Inside getReminder method--");

        UserEntity user = currentUserResolver.resolve(authentication);
        return ResponseEntity.status(HttpStatus.OK).body(ReminderSettingsResponse.from(user));
    }

    @PutMapping(path = "/reminder",
            produces = MediaType.APPLICATION_JSON_VALUE,
            consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> updateReminder(Authentication authentication, @Valid @RequestBody UpdateReminderRequest request) {
        logger.info("--Inside updateReminder method--");

        UserEntity user = currentUserResolver.resolve(authentication);
        UpdateReminderResult result = userReminderService.updateReminder(user, request.emailReminder(), request.reminderTime());

        if (result.emailNotVerified()) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(new MessageResponse(messageUtil.get("reminder.email.unverified")));
        }
        return ResponseEntity.status(HttpStatus.OK).body(ReminderSettingsResponse.from(user));
    }

    @PostMapping(path = "/reminder-email/request",
            produces = MediaType.APPLICATION_JSON_VALUE,
            consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<MessageResponse> requestReminderEmailCode(@Valid @RequestBody RequestReminderEmailRequest request) {
        logger.info("--Inside requestReminderEmailCode method--");

        OtpRequestResult result = userReminderService.requestReminderEmailCode(request.email());

        if (result.isRateLimited()) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).body(new MessageResponse(messageUtil.get("common.rate.limited")));
        }
        return ResponseEntity.status(HttpStatus.OK).body(new MessageResponse(messageUtil.get("auth.otp.sent.generic")));
    }

    @PostMapping(path = "/reminder-email/verify",
            produces = MediaType.APPLICATION_JSON_VALUE,
            consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> verifyReminderEmail(Authentication authentication, @Valid @RequestBody VerifyReminderEmailRequest request) {
        logger.info("--Inside verifyReminderEmail method--");

        UserEntity user = currentUserResolver.resolve(authentication);
        boolean verified = userReminderService.confirmReminderEmail(user, request.email(), request.code());

        if (!verified) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(new MessageResponse(messageUtil.get("auth.code.invalid")));
        }
        return ResponseEntity.status(HttpStatus.OK).body(ReminderSettingsResponse.from(user));
    }
}
