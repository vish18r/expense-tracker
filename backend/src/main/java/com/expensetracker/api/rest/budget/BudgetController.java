package com.expensetracker.api.rest.budget;

import com.expensetracker.api.rest.budget.dto.BudgetRequest;
import com.expensetracker.api.rest.budget.dto.BudgetResponse;
import com.expensetracker.core.service.budget.BudgetService;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/budgets")
public class BudgetController {

    private final BudgetService budgetService;
    private final CurrentUserResolver currentUserResolver;

    public BudgetController(BudgetService budgetService, CurrentUserResolver currentUserResolver) {
        this.budgetService = budgetService;
        this.currentUserResolver = currentUserResolver;
    }

    @PostMapping
    public ResponseEntity<BudgetResponse> create(@Valid @RequestBody BudgetRequest request, Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.status(HttpStatus.CREATED).body(budgetService.create(userId, request));
    }

    @GetMapping
    public ResponseEntity<List<BudgetResponse>> list(Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(budgetService.list(userId));
    }

    @GetMapping("/status")
    public ResponseEntity<List<BudgetResponse>> status(@RequestParam(required = false) String month, Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(budgetService.status(userId, month));
    }

    @PutMapping("/{id}")
    public ResponseEntity<BudgetResponse> update(@PathVariable UUID id, @Valid @RequestBody BudgetRequest request, Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(budgetService.update(userId, id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable UUID id, Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        budgetService.delete(userId, id);
        return ResponseEntity.noContent().build();
    }
}
