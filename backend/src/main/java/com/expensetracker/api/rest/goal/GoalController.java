package com.expensetracker.api.rest.goal;

import com.expensetracker.api.rest.goal.dto.ContributeRequest;
import com.expensetracker.api.rest.goal.dto.GoalListResponse;
import com.expensetracker.api.rest.goal.dto.GoalRequest;
import com.expensetracker.api.rest.goal.dto.GoalResponse;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import com.expensetracker.core.service.goal.GoalService;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/goals")
public class GoalController {

    private final GoalService goalService;
    private final CurrentUserResolver currentUserResolver;

    public GoalController(GoalService goalService, CurrentUserResolver currentUserResolver) {
        this.goalService = goalService;
        this.currentUserResolver = currentUserResolver;
    }

    @GetMapping
    public ResponseEntity<GoalListResponse> list(Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(goalService.list(userId));
    }

    @PostMapping
    public ResponseEntity<GoalResponse> create(@Valid @RequestBody GoalRequest request, Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.status(HttpStatus.CREATED).body(goalService.create(userId, request));
    }

    @PutMapping("/{id}")
    public ResponseEntity<GoalResponse> update(@PathVariable UUID id, @Valid @RequestBody GoalRequest request, Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(goalService.update(userId, id, request));
    }

    @PostMapping("/{id}/contribute")
    public ResponseEntity<GoalResponse> contribute(@PathVariable UUID id, @Valid @RequestBody ContributeRequest request, Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(goalService.contribute(userId, id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable UUID id, Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        goalService.delete(userId, id);
        return ResponseEntity.noContent().build();
    }
}
