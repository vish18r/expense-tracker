package com.expensetracker.api.rest.collection;

import com.expensetracker.api.rest.collection.dto.PullCollectionResponse;
import com.expensetracker.api.rest.collection.dto.PushCollectionRequest;
import com.expensetracker.api.rest.collection.dto.PushCollectionResponse;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import com.expensetracker.core.service.collection.DailyCollectionService;
import jakarta.validation.Valid;
import com.expensetracker.core.service.collection.CollectionQueries;
import com.expensetracker.core.service.collection.CollectionAdmin;
import java.util.Map;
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
    private final CollectionQueries queries;
    private final CollectionAdmin admin;
    private final CurrentUserResolver currentUserResolver;

    public DailyCollectionController(DailyCollectionService dailyCollectionService,
                                     CurrentUserResolver currentUserResolver,CollectionQueries queries,CollectionAdmin admin) {
        this.queries=queries;
        this.admin=admin;
        this.dailyCollectionService = dailyCollectionService;
        this.currentUserResolver = currentUserResolver;
    }

    @PostMapping(path = "/api/daily-collection/push", consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<PushCollectionResponse> push(@Valid @RequestBody PushCollectionRequest request,
                                                       Authentication authentication) {
        var user = currentUserResolver.resolve(authentication);
        return ResponseEntity.ok(dailyCollectionService.push(user, request.items()));
    }

    @GetMapping(path = "/api/daily-collection/pull", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<PullCollectionResponse> pull(
            @RequestParam(name = "cursor", required = false) String cursor,
            Authentication authentication) {
        var user = currentUserResolver.resolve(authentication);
        return ResponseEntity.ok(dailyCollectionService.pull(user, cursor));
    }

    @GetMapping({"/api/daily-collection/summary", "/daily-collection/summary"})
    public Object summary(@RequestParam("from") java.time.LocalDate from,
                          @RequestParam("to") java.time.LocalDate to, Authentication authentication) {
        return dailyCollectionService.range(currentUserResolver.resolve(authentication), from, to);
    }

    @PostMapping("/api/daily-collection/sources/push")
    public Object sources(@Valid @RequestBody DailyCollectionService.SourceBatch batch, Authentication authentication) {
        return dailyCollectionService.saveSources(currentUserResolver.resolve(authentication), batch.items());
    }

    @GetMapping("/api/daily-collection/sources/pull")
    public Object sources(@RequestParam(name="cursor", required=false) String cursor, Authentication authentication) {
        return dailyCollectionService.sources(currentUserResolver.resolve(authentication), cursor);
    }

    @GetMapping({"/api/search","/search"})
    public Object search(Authentication auth,@RequestParam Map<String,String> params) {
        return queries.search(currentUserResolver.resolve(auth),params);
    }

    @GetMapping("/api/daily-collection/shop-total")
    public Object total(Authentication auth){
        return Map.of("paise",admin.staffTotal(currentUserResolver.resolve(auth)));
    }
}
