package com.expensetracker.api.rest.payee;

import com.expensetracker.api.rest.payee.dto.PayeeRequest;
import com.expensetracker.api.rest.payee.dto.PayeeResponse;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import com.expensetracker.core.service.payee.PayeeService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class PayeeController {

    private final PayeeService payeeService;
    private final CurrentUserResolver currentUserResolver;

    public PayeeController(PayeeService payeeService, CurrentUserResolver currentUserResolver) {
        this.payeeService = payeeService;
        this.currentUserResolver = currentUserResolver;
    }

    @GetMapping(path = "/api/payees", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<List<PayeeResponse>> list(Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(payeeService.list(userId));
    }

    @PutMapping(path = "/api/payees", consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<PayeeResponse> upsert(@Valid @RequestBody PayeeRequest request,
                                                 Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(payeeService.upsert(userId, request.raw(), request.displayName()));
    }
}
