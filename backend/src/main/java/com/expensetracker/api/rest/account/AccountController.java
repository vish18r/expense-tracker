package com.expensetracker.api.rest.account;

import com.expensetracker.api.rest.account.dto.DeleteAccountRequest;
import com.expensetracker.api.rest.auth.dto.MessageResponse;
import com.expensetracker.core.service.account.AccountDeletionService;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Lets a signed-in user permanently delete their own account and all their data. */
@RestController
@RequestMapping("/api/me")
public class AccountController {

    private final AccountDeletionService accountDeletionService;
    private final CurrentUserResolver currentUserResolver;

    public AccountController(AccountDeletionService accountDeletionService, CurrentUserResolver currentUserResolver) {
        this.accountDeletionService = accountDeletionService;
        this.currentUserResolver = currentUserResolver;
    }

    @DeleteMapping(consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<MessageResponse> deleteAccount(@Valid @RequestBody DeleteAccountRequest request,
                                                         Authentication authentication) {
        var user = currentUserResolver.resolve(authentication);
        accountDeletionService.deleteOwnAccount(user.getId(), request.currentPassword(), request.confirm());
        return ResponseEntity.ok(new MessageResponse("Your account and data were deleted."));
    }
}
