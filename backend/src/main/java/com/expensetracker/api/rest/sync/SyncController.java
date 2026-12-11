package com.expensetracker.api.rest.sync;


import com.expensetracker.core.service.sync.SyncService;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import com.expensetracker.api.rest.sync.dto.BackupResponse;
import com.expensetracker.api.rest.sync.dto.SyncPullResponse;
import com.expensetracker.api.rest.sync.dto.SyncPushRequest;
import com.expensetracker.api.rest.sync.dto.SyncPushResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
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

    private static final Logger logger = LoggerFactory.getLogger(SyncController.class);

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
    @PostMapping(path = "/api/sync/push",
            produces = MediaType.APPLICATION_JSON_VALUE,
            consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<SyncPushResponse> push(@RequestBody SyncPushRequest request, Authentication authentication) {
        logger.info("--Inside push method--");

        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.status(HttpStatus.OK).body(syncService.push(userId, request));
    }

    /**
     * Pulls all category and transaction changes made after the given instant.
     *
     * @param since          the lower bound (exclusive) on last-updated time
     * @param authentication the request's authentication
     * @return the matching changes, plus the server's current time
     */
    @GetMapping(path = "/api/sync/pull",
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<SyncPullResponse> pull(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant since,
            @RequestParam(required = false) Integer limit,
            @RequestParam(required = false) String cursor,
            Authentication authentication) {
        logger.info("--Inside pull method--");

        UUID userId = currentUserResolver.resolve(authentication).getId();
        SyncPullResponse body = syncService.pull(userId, since, limit, cursor);
        if (body == null) {
            return ResponseEntity.badRequest().build();
        }
        return ResponseEntity.status(HttpStatus.OK).body(body);
    }

    /**
     * Exports all of the authenticated user's current data as JSON.
     *
     * @param authentication the request's authentication
     * @return the full backup payload
     */
    @GetMapping(path = "/api/backup",
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<BackupResponse> backup(Authentication authentication) {
        logger.info("--Inside backup method--");

        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.status(HttpStatus.OK).body(syncService.backup(userId));
    }
}
