package com.expensetracker.api.rest.dashboard;


import com.expensetracker.core.service.dashboard.DashboardService;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import com.expensetracker.api.rest.dashboard.dto.DashboardResponse;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/**
 * REST controller for the authenticated user's dashboard summary.
 * Handles HTTP requests and delegates all business logic to {@link DashboardService}.
 */
@RestController
public class DashboardController {

    private final DashboardService dashboardService;
    private final CurrentUserResolver currentUserResolver;

    /**
     * Creates the controller with its service dependencies.
     *
     * @param dashboardService    service computing dashboard business logic
     * @param currentUserResolver resolver used to identify the authenticated user
     */
    public DashboardController(DashboardService dashboardService, CurrentUserResolver currentUserResolver) {
        this.dashboardService = dashboardService;
        this.currentUserResolver = currentUserResolver;
    }

    /**
     * Returns the authenticated user's dashboard for a month: income/expense totals, savings
     * rate, average daily spend, top expense categories, and a multi-month trend.
     *
     * @param month          the month to report on, in {@code YYYY-MM} format
     * @param months         how many months (including the requested one) the trend should cover
     * @param authentication the request's authentication
     * @return the computed {@link DashboardResponse}
     */
    @GetMapping("/api/dashboard")
    public ResponseEntity<DashboardResponse> dashboard(@RequestParam String month,
                                                        @RequestParam(defaultValue = "6") int months,
                                                        Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(dashboardService.getDashboard(userId, month, months));
    }
}
