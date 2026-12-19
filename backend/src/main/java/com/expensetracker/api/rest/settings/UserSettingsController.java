package com.expensetracker.api.rest.settings;

import com.expensetracker.api.rest.settings.dto.AppearanceDto;
import com.expensetracker.api.rest.settings.dto.UserSettingsDto;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import com.expensetracker.core.service.settings.UserSettingsService;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class UserSettingsController {

    private final UserSettingsService service;
    private final CurrentUserResolver currentUserResolver;

    public UserSettingsController(UserSettingsService service, CurrentUserResolver currentUserResolver) {
        this.service = service;
        this.currentUserResolver = currentUserResolver;
    }

    @GetMapping(path = "/api/me/settings", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<UserSettingsDto> get(Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(service.get(userId));
    }

    @PutMapping(path = "/api/me/settings", consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<UserSettingsDto> save(@Valid @RequestBody UserSettingsDto request,
                                                Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(service.save(userId, request));
    }

    @GetMapping(path = "/api/me/appearance", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<AppearanceDto> getAppearance(Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(service.getAppearance(userId));
    }

    @PutMapping(path = "/api/me/appearance", consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<AppearanceDto> saveAppearance(@Valid @RequestBody AppearanceDto request,
                                                        Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(service.saveAppearance(userId, request));
    }
}
