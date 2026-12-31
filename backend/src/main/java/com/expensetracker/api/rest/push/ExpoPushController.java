package com.expensetracker.api.rest.push;

import com.expensetracker.api.rest.auth.dto.MessageResponse;
import com.expensetracker.api.rest.push.dto.RegisterExpoTokenRequest;
import com.expensetracker.common.util.MessageUtil;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import com.expensetracker.core.service.push.ExpoPushTokenService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Registers the authenticated user's Expo push token (used for app release notifications). */
@RestController
@RequestMapping("/api/push")
public class ExpoPushController {

    private final ExpoPushTokenService expoPushTokenService;
    private final CurrentUserResolver currentUserResolver;
    private final MessageUtil messageUtil;

    public ExpoPushController(ExpoPushTokenService expoPushTokenService, CurrentUserResolver currentUserResolver,
                              MessageUtil messageUtil) {
        this.expoPushTokenService = expoPushTokenService;
        this.currentUserResolver = currentUserResolver;
        this.messageUtil = messageUtil;
    }

    @PostMapping(path = "/expo-token",
            produces = MediaType.APPLICATION_JSON_VALUE,
            consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<MessageResponse> registerExpoToken(@Valid @RequestBody RegisterExpoTokenRequest request,
                                                             Authentication authentication) {
        expoPushTokenService.register(currentUserResolver.resolve(authentication).getId(), request.token());
        return ResponseEntity.status(HttpStatus.OK).body(new MessageResponse(messageUtil.get("expo.token.registered")));
    }
}
