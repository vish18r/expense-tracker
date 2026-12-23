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
import org.springframework.web.bind.annotation.*;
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

    @RequestMapping(method={RequestMethod.PATCH,RequestMethod.PUT},path = "/{id}/read", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Map<String, Boolean>> markRead(@PathVariable UUID id, Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        notificationService.markRead(userId, id);
        return ResponseEntity.ok(Map.of("read", true));
    }

    @GetMapping("/unread-count")
    public Map<String,Long> unread(Authentication authentication) {
        return Map.of("unreadCount", notificationService.unread(currentUserResolver.resolve(authentication).getId()));
    }

    @DeleteMapping("/{id}")
    public Map<String,Boolean> dismiss(@PathVariable UUID id,Authentication authentication) {
        notificationService.dismiss(currentUserResolver.resolve(authentication).getId(),id);
        return Map.of("dismissed",true);
    }

    @RequestMapping(method={RequestMethod.POST,RequestMethod.PUT},path = "/read-all", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Map<String, Integer>> markAllRead(Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(Map.of("updated", notificationService.markAllRead(userId)));
    }
}
