package com.expensetracker.api.rest.ledger;

import com.expensetracker.api.rest.admin.dto.PageResponse;
import com.expensetracker.api.rest.ledger.dto.LedgerEntryRequest;
import com.expensetracker.api.rest.ledger.dto.LedgerEntryResponse;
import com.expensetracker.api.rest.ledger.dto.LedgerSummaryResponse;
import com.expensetracker.api.rest.ledger.dto.LedgerTodayResponse;
import com.expensetracker.api.rest.ledger.dto.ReverseRequest;
import com.expensetracker.common.util.ClientIp;
import com.expensetracker.common.util.PageRequestSupport;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import com.expensetracker.core.service.ledger.LedgerService;
import com.expensetracker.domain.entity.ledger.LedgerEventType;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * The collection ledger. Roles are enforced here on the server: STAFF can add entries and see their own
 * day; only the SUPER_ADMIN can list the whole ledger or reverse an entry.
 */
@RestController
@RequestMapping("/api/ledger")
public class LedgerController {

    private final LedgerService ledgerService;
    private final CurrentUserResolver currentUserResolver;

    public LedgerController(LedgerService ledgerService, CurrentUserResolver currentUserResolver) {
        this.ledgerService = ledgerService;
        this.currentUserResolver = currentUserResolver;
    }

    /** 201 when newly saved, 200 when the same idempotency key had already been saved. */
    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasAnyRole('STAFF','SUPER_ADMIN')")
    public ResponseEntity<LedgerEntryResponse> add(@Valid @RequestBody LedgerEntryRequest request,
                                                   Authentication authentication, HttpServletRequest http) {
        var result = ledgerService.add(currentUserResolver.resolve(authentication), request, ClientIp.of(http));
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK).body(result.entry());
    }

    @GetMapping(path = "/today", produces = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasAnyRole('STAFF','SUPER_ADMIN')")
    public ResponseEntity<LedgerTodayResponse> today(Authentication authentication) {
        return ResponseEntity.ok(ledgerService.today(currentUserResolver.resolve(authentication)));
    }

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ResponseEntity<PageResponse<LedgerEntryResponse>> search(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) UUID user,
            @RequestParam(required = false) LedgerEventType eventType,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        return ResponseEntity.ok(PageResponse.of(
                ledgerService.search(from, to, user, eventType, PageRequestSupport.of(page, size))));
    }

    /** Totals for a day. STAFF get their own totals only; the by-user breakdown is for the super admin. */
    @GetMapping(path = "/summary", produces = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasAnyRole('STAFF','SUPER_ADMIN')")
    public ResponseEntity<LedgerSummaryResponse> summary(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            Authentication authentication) {
        return ResponseEntity.ok(ledgerService.summary(currentUserResolver.resolve(authentication), date));
    }

    @PostMapping(path = "/{id}/reverse", consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ResponseEntity<LedgerService.ReverseResult> reverse(@PathVariable UUID id,
                                                               @Valid @RequestBody ReverseRequest request,
                                                               Authentication authentication, HttpServletRequest http) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ledgerService.reverse(
                currentUserResolver.resolve(authentication), id, request.reason(), request.correction(), ClientIp.of(http)));
    }
}
