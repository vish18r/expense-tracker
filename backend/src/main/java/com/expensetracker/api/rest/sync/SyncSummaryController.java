package com.expensetracker.api.rest.sync;

import com.expensetracker.api.rest.sync.dto.SyncSummaryResponse;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import com.expensetracker.core.service.sync.SyncSummaryService;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** Per-table counts and totals for "Verify cloud backup". Kept apart from SyncController. */
@RestController
public class SyncSummaryController {

    private final SyncSummaryService syncSummaryService;
    private final CurrentUserResolver currentUserResolver;

    public SyncSummaryController(SyncSummaryService syncSummaryService, CurrentUserResolver currentUserResolver) {
        this.syncSummaryService = syncSummaryService;
        this.currentUserResolver = currentUserResolver;
    }

    @GetMapping(path = "/api/sync/summary", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<SyncSummaryResponse> summary(Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(syncSummaryService.summarize(userId));
    }
}
