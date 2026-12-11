package com.expensetracker.api.rest.insights;

import com.expensetracker.api.rest.insights.dto.InsightsResponse;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import com.expensetracker.core.service.insights.AnalyticsService;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Range analytics (series, total, category breakdown) for the Insights screen. */
@RestController
public class InsightsController {

    private final AnalyticsService analyticsService;
    private final CurrentUserResolver currentUserResolver;

    public InsightsController(AnalyticsService analyticsService, CurrentUserResolver currentUserResolver) {
        this.analyticsService = analyticsService;
        this.currentUserResolver = currentUserResolver;
    }

    @GetMapping(path = "/api/insights", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<InsightsResponse> insights(@RequestParam(defaultValue = "EXPENSE") String type,
                                                      @RequestParam(defaultValue = "1M") String range,
                                                      Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(analyticsService.insights(userId, type, range));
    }
}
