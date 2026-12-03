package com.expensetracker.api.rest.account;

import com.expensetracker.api.rest.account.dto.AccountRequest;
import com.expensetracker.api.rest.account.dto.AccountResponse;
import com.expensetracker.core.service.account.AccountService;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import com.expensetracker.domain.entity.user.UserEntity;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/**
 * REST controller for the authenticated user's accounts/wallets.
 */
@RestController
public class AccountController {

    private final AccountService accountService;
    private final CurrentUserResolver currentUserResolver;

    public AccountController(AccountService accountService, CurrentUserResolver currentUserResolver) {
        this.accountService = accountService;
        this.currentUserResolver = currentUserResolver;
    }

    @GetMapping("/api/accounts")
    public ResponseEntity<List<AccountResponse>> list(Authentication authentication) {
        UserEntity user = currentUserResolver.resolve(authentication);
        return ResponseEntity.ok(accountService.list(user.getId()));
    }

    @PostMapping("/api/accounts")
    public ResponseEntity<AccountResponse> create(Authentication authentication, @Valid @RequestBody AccountRequest request) {
        UserEntity user = currentUserResolver.resolve(authentication);
        return ResponseEntity.ok(accountService.create(user.getId(), request.name(), request.openingBalance()));
    }

    @PutMapping("/api/accounts/{id}")
    public ResponseEntity<AccountResponse> update(Authentication authentication, @PathVariable UUID id,
                                                   @Valid @RequestBody AccountRequest request) {
        UserEntity user = currentUserResolver.resolve(authentication);
        return accountService.update(user.getId(), id, request.name(), request.openingBalance())
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @DeleteMapping("/api/accounts/{id}")
    public ResponseEntity<Void> delete(Authentication authentication, @PathVariable UUID id) {
        UserEntity user = currentUserResolver.resolve(authentication);
        boolean deleted = accountService.delete(user.getId(), id);
        return deleted ? ResponseEntity.noContent().build() : ResponseEntity.notFound().build();
    }
}
