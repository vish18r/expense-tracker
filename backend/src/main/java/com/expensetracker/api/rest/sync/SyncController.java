package com.expensetracker.api.rest.sync;


import com.expensetracker.core.service.sync.SyncService;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import com.expensetracker.api.rest.sync.dto.BackupResponse;
import com.expensetracker.api.rest.sync.dto.SyncPullResponse;
import com.expensetracker.api.rest.sync.dto.SyncPushRequest;
import com.expensetracker.api.rest.sync.dto.SyncPushResponse;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.UUID;

/**
 * REST controller for offline sync (push/pull) and full-data backup export, scoped to the
 * authenticated user. Handles HTTP requests and delegates all business logic to {@link SyncService}.
 */
@RestController
public class SyncController {

    private final SyncService syncService;
    private final CurrentUserResolver currentUserResolver;

    /**
     * Creates the controller with its service dependencies.
     *
     * @param syncService         service handling sync and backup business logic
     * @param currentUserResolver resolver used to identify the authenticated user
     */
    public SyncController(SyncService syncService, CurrentUserResolver currentUserResolver) {
        this.syncService = syncService;
        this.currentUserResolver = currentUserResolver;
    }

    /**
     * Pushes a batch of locally changed categories and transactions, applying last-write-wins
     * conflict resolution against the server's copies.
     *
     * @param request        the pushed categories and transactions
     * @param authentication the request's authentication
     * @return counts of applied versus conflict-skipped records
     */
    @PostMapping("/api/sync/push")
    public ResponseEntity<SyncPushResponse> push(@RequestBody SyncPushRequest request, Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(syncService.push(userId, request));
    }

    /**
     * Pulls all category and transaction changes made after the given instant.
     *
     * @param since          the lower bound (exclusive) on last-updated time
     * @param authentication the request's authentication
     * @return the matching changes, plus the server's current time
     */
    @GetMapping("/api/sync/pull")
    public ResponseEntity<SyncPullResponse> pull(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant since,
            Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(syncService.pull(userId, since));
    }

    /**
     * Exports all of the authenticated user's current data as JSON.
     *
     * @param authentication the request's authentication
     * @return the full backup payload
     */
    @GetMapping("/api/backup")
    public ResponseEntity<BackupResponse> backup(Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(syncService.backup(userId));
    }
}
