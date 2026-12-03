package com.expensetracker.api.rest.account;

import com.expensetracker.api.rest.account.dto.TransferRequest;
import com.expensetracker.api.rest.account.dto.TransferResponse;
import com.expensetracker.api.rest.auth.dto.MessageResponse;
import com.expensetracker.core.service.account.TransferResult;
import com.expensetracker.core.service.account.TransferService;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import com.expensetracker.domain.entity.user.UserEntity;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * REST controller for moving money between two of the authenticated user's own accounts.
 */
@RestController
public class TransferController {

    private final TransferService transferService;
    private final CurrentUserResolver currentUserResolver;

    public TransferController(TransferService transferService, CurrentUserResolver currentUserResolver) {
        this.transferService = transferService;
        this.currentUserResolver = currentUserResolver;
    }

    @GetMapping("/api/transfers")
    public ResponseEntity<List<TransferResponse>> list(Authentication authentication) {
        UserEntity user = currentUserResolver.resolve(authentication);
        return ResponseEntity.ok(transferService.list(user.getId()));
    }

    @PostMapping("/api/transfers")
    public ResponseEntity<?> create(Authentication authentication, @Valid @RequestBody TransferRequest request) {
        UserEntity user = currentUserResolver.resolve(authentication);
        TransferResult result = transferService.create(user.getId(), request);

        if (result.sameAccount()) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(new MessageResponse("TransferEntity must be between two different accounts."));
        }
        if (result.accountNotFound()) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(new MessageResponse("One of those accounts doesn't exist."));
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(result.transfer());
    }
}
