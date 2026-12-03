package com.expensetracker.api.rest.transaction;


import com.expensetracker.core.service.transaction.TransactionService;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import com.expensetracker.core.service.push.PushNotificationService;
import com.expensetracker.common.util.PageRequestSupport;
import com.expensetracker.common.util.QuickEntryParser;
import com.expensetracker.api.rest.auth.dto.MessageResponse;
import com.expensetracker.api.rest.transaction.dto.DuplicateRemoveRequest;
import com.expensetracker.api.rest.transaction.dto.DuplicateRemoveResponse;
import com.expensetracker.api.rest.transaction.dto.DuplicatesResponse;
import com.expensetracker.api.rest.transaction.dto.ImportCountResponse;
import com.expensetracker.api.rest.transaction.dto.QuickEntryRequest;
import com.expensetracker.api.rest.transaction.dto.QuickEntryResponse;
import com.expensetracker.api.rest.transaction.dto.SummaryResponse;
import com.expensetracker.api.rest.transaction.dto.TransactionRequest;
import com.expensetracker.api.rest.transaction.dto.TransactionResponse;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.ws.DataChangeBroadcaster;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/**
 * REST controller for managing the authenticated user's transactions, and the monthly summary.
 * Handles HTTP requests and delegates all business logic to {@link TransactionService}.
 */
@RestController
public class TransactionController {

    private final TransactionService transactionService;
    private final CurrentUserResolver currentUserResolver;
    private final DataChangeBroadcaster dataChangeBroadcaster;
    private final PushNotificationService pushNotificationService;

    /**
     * Creates the controller with its service dependencies.
     *
     * @param transactionService      service handling transaction business logic
     * @param currentUserResolver     resolver used to identify the authenticated user
     * @param dataChangeBroadcaster   broadcaster used to push live update events over WebSocket
     * @param pushNotificationService service used to send FCM push notifications
     */
    public TransactionController(TransactionService transactionService,
                                  CurrentUserResolver currentUserResolver,
                                  DataChangeBroadcaster dataChangeBroadcaster,
                                  PushNotificationService pushNotificationService) {
        this.transactionService = transactionService;
        this.currentUserResolver = currentUserResolver;
        this.dataChangeBroadcaster = dataChangeBroadcaster;
        this.pushNotificationService = pushNotificationService;
    }

    /**
     * Lists the authenticated user's transactions, optionally filtered to a month and/or a
     * free-text search over the note field.
     *
     * @param month          the month to filter to, in {@code YYYY-MM} format, or omitted for all months
     * @param search         free text to search for in the note field, or omitted for none
     * @param page           zero-based page index
     * @param size           page size
     * @param authentication the request's authentication
     * @return a page of {@link TransactionResponse}
     */
    @GetMapping("/api/transactions")
    public ResponseEntity<Page<TransactionResponse>> list(@RequestParam(required = false) String month,
                                                            @RequestParam(required = false) String search,
                                                            @RequestParam(defaultValue = "0") int page,
                                                            @RequestParam(defaultValue = "20") int size,
                                                            Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        Pageable pageable = PageRequestSupport.of(page, size);
        return ResponseEntity.ok(transactionService.list(userId, month, search, pageable));
    }

    /**
     * Fetches a single transaction owned by the authenticated user.
     *
     * @param id             the transaction id
     * @param authentication the request's authentication
     * @return the matching {@link TransactionResponse}
     */
    @GetMapping("/api/transactions/{id}")
    public ResponseEntity<TransactionResponse> get(@PathVariable UUID id, Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(transactionService.get(userId, id));
    }

    /**
     * Creates a new transaction owned by the authenticated user.
     *
     * @param request        the transaction fields
     * @param authentication the request's authentication
     * @return 201 with the created {@link TransactionResponse}
     */
    @PostMapping("/api/transactions")
    public ResponseEntity<?> create(@Valid @RequestBody TransactionRequest request,
                                     Authentication authentication) {
        UserEntity user = currentUserResolver.resolve(authentication);

        if (request.smsBody() != null) {
            TransactionService.ImportResult result = transactionService.createFromSmsImport(user.getId(), request);
            if (result.imported() > 0) {
                dataChangeBroadcaster.notifyDataChanged(user.getEmail(), "transaction", "created", result.transactionId());
                pushNotificationService.sendToUser(user.getId(), "TransactionEntity added",
                        "A new " + request.type() + " of " + request.amount() + " was imported from SMS.");
            }
            return ResponseEntity.ok(new ImportCountResponse(result.imported(), result.skipped()));
        }

        TransactionResponse response = transactionService.create(user.getId(), request);
        dataChangeBroadcaster.notifyDataChanged(user.getEmail(), "transaction", "created", response.id());
        pushNotificationService.sendToUser(user.getId(), "TransactionEntity added",
                "A new " + response.type() + " of " + response.amount() + " was added.");
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    /**
     * Lists groups of the authenticated user's transactions flagged for duplicate review.
     * Nothing is deleted -- see {@link #removeDuplicates}.
     *
     * @param authentication the request's authentication
     * @return the flagged groups
     */
    @GetMapping("/api/transactions/duplicates")
    public ResponseEntity<DuplicatesResponse> duplicates(Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(transactionService.listDuplicates(userId));
    }

    /**
     * Removes confirmed exact-duplicate SMS imports, keeping the oldest row in each group.
     * Writes a JSON backup of the user's transactions first.
     *
     * @param request        the ids to remove and the required confirmation flag
     * @param authentication the request's authentication
     * @return how many rows were deleted, and the backup file's name
     */
    @PostMapping("/api/transactions/duplicates/remove")
    public ResponseEntity<DuplicateRemoveResponse> removeDuplicates(@RequestBody DuplicateRemoveRequest request,
                                                                     Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(transactionService.removeDuplicates(userId, request));
    }

    /**
     * Parses a short free-text phrase (e.g. "lunch 250 cash") into transaction fields, for the
     * home screen's quick-entry bar. Parsing only -- nothing is saved here; the mobile app opens
     * the add-entry screen pre-filled with the result for the user to confirm.
     *
     * @param request the phrase to parse
     * @return 200 with the parsed fields, or 400 if no amount could be found
     */
    @PostMapping("/api/transactions/quick")
    public ResponseEntity<?> quickParse(@Valid @RequestBody QuickEntryRequest request) {
        var parsed = QuickEntryParser.parse(request.text());
        if (parsed.isEmpty()) {
            return ResponseEntity.badRequest()
                    .body(new MessageResponse("I couldn't find an amount. Try 'lunch 250'."));
        }
        return ResponseEntity.ok(QuickEntryResponse.from(parsed.get()));
    }

    /**
     * Updates an existing transaction owned by the authenticated user.
     *
     * @param id             the transaction id
     * @param request        the new transaction fields
     * @param authentication the request's authentication
     * @return the updated {@link TransactionResponse}
     */
    @PutMapping("/api/transactions/{id}")
    public ResponseEntity<TransactionResponse> update(@PathVariable UUID id,
                                                       @Valid @RequestBody TransactionRequest request,
                                                       Authentication authentication) {
        UserEntity user = currentUserResolver.resolve(authentication);
        TransactionResponse response = transactionService.update(user.getId(), id, request);
        dataChangeBroadcaster.notifyDataChanged(user.getEmail(), "transaction", "updated", id);
        return ResponseEntity.ok(response);
    }

    /**
     * Deletes a transaction owned by the authenticated user.
     *
     * @param id             the transaction id
     * @param authentication the request's authentication
     * @return 204 on success
     */
    @DeleteMapping("/api/transactions/{id}")
    public ResponseEntity<Void> delete(@PathVariable UUID id, Authentication authentication) {
        UserEntity user = currentUserResolver.resolve(authentication);
        transactionService.delete(user.getId(), id);
        dataChangeBroadcaster.notifyDataChanged(user.getEmail(), "transaction", "deleted", id);
        return ResponseEntity.noContent().build();
    }

    /**
     * Summarizes the authenticated user's income, expense, and per-category totals for a month.
     *
     * @param month          the month to summarize, in {@code YYYY-MM} format
     * @param authentication the request's authentication
     * @return the computed {@link SummaryResponse}
     */
    @GetMapping("/api/summary")
    public ResponseEntity<SummaryResponse> summary(@RequestParam String month, Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(transactionService.summarize(userId, month));
    }
}
