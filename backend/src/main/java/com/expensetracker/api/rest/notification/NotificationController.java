package com.expensetracker.api.rest.notification;

import com.expensetracker.api.rest.notification.dto.NotificationListResponse;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import com.expensetracker.core.service.notification.NotificationService;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

    private final NotificationService notificationService;
    private final CurrentUserResolver currentUserResolver;

    public NotificationController(NotificationService notificationService, CurrentUserResolver currentUserResolver) {
        this.notificationService = notificationService;
        this.currentUserResolver = currentUserResolver;
    }

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<NotificationListResponse> list(@RequestParam(defaultValue = "all") String filter,
                                                          @RequestParam(defaultValue = "0") int page,
                                                          @RequestParam(defaultValue = "30") int size,
                                                          Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(notificationService.list(userId, filter, page, size));
    }

    @PutMapping(path = "/{id}/read", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Map<String, Boolean>> markRead(@PathVariable UUID id, Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        notificationService.markRead(userId, id);
        return ResponseEntity.ok(Map.of("read", true));
    }

    @PutMapping(path = "/read-all", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Map<String, Integer>> markAllRead(Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(Map.of("updated", notificationService.markAllRead(userId)));
    }
}
