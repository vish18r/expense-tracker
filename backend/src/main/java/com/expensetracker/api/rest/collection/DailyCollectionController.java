package com.expensetracker.api.rest.collection;

import com.expensetracker.api.rest.collection.dto.PullCollectionResponse;
import com.expensetracker.api.rest.collection.dto.PushCollectionRequest;
import com.expensetracker.api.rest.collection.dto.PushCollectionResponse;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import com.expensetracker.core.service.collection.DailyCollectionService;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class DailyCollectionController {

    private final DailyCollectionService dailyCollectionService;
    private final CurrentUserResolver currentUserResolver;

    public DailyCollectionController(DailyCollectionService dailyCollectionService,
                                     CurrentUserResolver currentUserResolver) {
        this.dailyCollectionService = dailyCollectionService;
        this.currentUserResolver = currentUserResolver;
    }

    @PostMapping(path = "/api/daily-collection/push", consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<PushCollectionResponse> push(@Valid @RequestBody PushCollectionRequest request,
                                                       Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(dailyCollectionService.push(userId, request.items()));
    }

    @GetMapping(path = "/api/daily-collection/pull", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<PullCollectionResponse> pull(
            @RequestParam(name = "cursor", required = false) String cursor,
            Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(dailyCollectionService.pull(userId, cursor));
    }
}
