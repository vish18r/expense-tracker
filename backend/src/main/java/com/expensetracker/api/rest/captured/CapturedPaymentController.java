package com.expensetracker.api.rest.captured;

import com.expensetracker.api.rest.captured.dto.CapturedPaymentsPage;
import com.expensetracker.api.rest.collection.dto.PushCollectionResponse;
import com.expensetracker.api.rest.captured.dto.CapturedPaymentItem;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import com.expensetracker.core.service.captured.CapturedPaymentService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;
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
public class CapturedPaymentController {

    private final CapturedPaymentService service;
    private final CurrentUserResolver currentUserResolver;

    public CapturedPaymentController(CapturedPaymentService service, CurrentUserResolver currentUserResolver) {
        this.service = service;
        this.currentUserResolver = currentUserResolver;
    }

    @PostMapping(path = "/api/captured-payments/push", consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<PushCollectionResponse> push(@Valid @RequestBody PushBody request,
                                                       Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(service.push(userId, request.items()));
    }

    @GetMapping(path = "/api/captured-payments/pull", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<CapturedPaymentsPage> pull(
            @RequestParam(name = "cursor", required = false) String cursor, Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(service.pull(userId, cursor));
    }

    /** Push body: at most 500 items per request. */
    public record PushBody(@NotNull @jakarta.validation.constraints.Size(max = 500) @Valid
                           List<CapturedPaymentItem> items) {
    }
}
