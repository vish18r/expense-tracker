package com.expensetracker.core.service.transaction;


import com.expensetracker.common.util.FingerprintUtil;
import com.expensetracker.core.service.notification.NotificationRuleService;
import com.expensetracker.domain.entity.transaction.TransactionEntity;
import com.expensetracker.domain.repository.transaction.TransactionRepository;
import com.expensetracker.api.rest.transaction.dto.DuplicateGroupResponse;
import com.expensetracker.api.rest.transaction.dto.DuplicateRemoveRequest;
import com.expensetracker.api.rest.transaction.dto.DuplicateRemoveResponse;
import com.expensetracker.api.rest.transaction.dto.DuplicatesResponse;
import com.expensetracker.api.rest.transaction.dto.SummaryResponse;
import com.expensetracker.api.rest.transaction.dto.TransactionRequest;
import com.expensetracker.api.rest.transaction.dto.TransactionResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Service layer for transaction business logic, scoped to the authenticated user.
 */
@Service
public class TransactionService {

    private final TransactionRepository transactionRepository;
    private final ObjectMapper objectMapper;
    private final String backupDir;
    private final NotificationRuleService notificationRuleService;

    /**
     * Creates the service with its repository dependency.
     *
     * @param transactionRepository repository for persisted transactions
     * @param objectMapper          mapper used to write the pre-delete JSON backup
     * @param backupDir             directory the pre-delete JSON backup is written to
     * @param notificationRuleService creates budget/income/large-amount notifications after a save
     */
    public TransactionService(TransactionRepository transactionRepository,
                               ObjectMapper objectMapper,
                               @Value("${app.backup.dir:${java.io.tmpdir}/expense-tracker-backups}") String backupDir,
                               NotificationRuleService notificationRuleService) {
        this.transactionRepository = transactionRepository;
        this.objectMapper = objectMapper;
        this.backupDir = backupDir;
        this.notificationRuleService = notificationRuleService;
    }

    /**
     * Lists non-deleted transactions owned by the given user.
     *
     * @param userId   the owning user's id
     * @param pageable paging information
     * @return a page of {@link TransactionResponse}
     */
    public Page<TransactionResponse> list(UUID userId, Pageable pageable) {
        return transactionRepository.findByUserIdAndDeletedFalse(userId, pageable).map(TransactionResponse::from);
    }

    /**
     * Lists non-deleted transactions owned by the given user, optionally filtered to a month
     * and/or a free-text search over the note field.
     *
     * @param userId   the owning user's id
     * @param month    the month to filter to, in {@code YYYY-MM} format, or null/blank for all months
     * @param search   free text to search for in the note field (case-insensitive), or null/blank for none
     * @param pageable paging information
     * @return a page of {@link TransactionResponse}
     * @throws ResponseStatusException 400 if the month is not in {@code YYYY-MM} format
     */
    public Page<TransactionResponse> list(UUID userId, String month, String search, Pageable pageable) {
        LocalDate from = null;
        LocalDate to = null;
        if (month != null && !month.isBlank()) {
            YearMonth yearMonth = parseMonth(month);
            from = yearMonth.atDay(1);
            to = yearMonth.atEndOfMonth();
        }

        String normalizedSearch = (search == null || search.isBlank()) ? null : search.trim();

        return transactionRepository.findFiltered(userId, from, to, normalizedSearch, pageable)
                .map(TransactionResponse::from);
    }

    /**
     * Fetches a single transaction owned by the given user.
     *
     * @param userId        the owning user's id
     * @param transactionId the transaction to fetch
     * @return the matching transaction
     * @throws ResponseStatusException 404 if no such transaction exists for this user
     */
    public TransactionResponse get(UUID userId, UUID transactionId) {
        return TransactionResponse.from(findOwned(userId, transactionId));
    }

    /**
     * Creates a new transaction owned by the given user.
     *
     * @param userId  the owning user's id
     * @param request the transaction fields
     * @return the created transaction
     */
    public TransactionResponse create(UUID userId, TransactionRequest request) {
        TransactionEntity transaction = buildEntity(userId, request);
        transactionRepository.save(transaction);
        fireNotificationRules(transaction);
        return TransactionResponse.from(transaction);
    }

    /**
     * Result of {@link #createFromSmsImport}: either the transaction was saved ({@code imported
     * == 1}, {@code transactionId} set), or it was skipped as a repeat import of an SMS this
     * user already has a transaction for ({@code skipped == 1}, {@code transactionId} null).
     */
    public record ImportResult(int imported, int skipped, UUID transactionId) {
    }

    /**
     * Creates a transaction imported from an SMS, skipping it instead of saving a duplicate if
     * its fingerprint (sender + body + received time) matches one this user already has. Never
     * updates or deletes an existing row.
     *
     * @param userId  the owning user's id
     * @param request the transaction fields, including the SMS's sender/body/received time
     * @return the import outcome
     */
    @Transactional
    public ImportResult createFromSmsImport(UUID userId, TransactionRequest request) {
        String fingerprint = computeFingerprint(request.smsSender(), request.smsBody(), request.smsReceivedAtEpochMillis());
        if (fingerprint != null
                && transactionRepository.existsByUserIdAndDeletedFalseAndSmsFingerprint(userId, fingerprint)) {
            return new ImportResult(0, 1, null);
        }

        TransactionEntity transaction = buildEntity(userId, request);
        if (fingerprint != null) {
            transaction.setSmsFingerprint(fingerprint);
            transaction.setSmsReceivedAt(Instant.ofEpochMilli(request.smsReceivedAtEpochMillis()));
            transaction.setSmsSender(request.smsSender());
        }
        transactionRepository.save(transaction);
        fireNotificationRules(transaction);
        return new ImportResult(1, 0, transaction.getId());
    }

    /**
     * Lists groups of this user's transactions flagged for duplicate review: an {@code "exact"}
     * group shares one SMS fingerprint (a true repeat import), a {@code "possible_repeat"} group
     * merely shares the same amount/date/note with different fingerprints. Nothing is deleted.
     *
     * @param userId the owning user's id
     * @return the flagged groups
     */
    public DuplicatesResponse listDuplicates(UUID userId) {
        List<TransactionEntity> all = transactionRepository.findByUserIdAndDeletedFalse(userId);

        Map<String, List<TransactionEntity>> byFingerprint = all.stream()
                .filter(t -> t.getSmsFingerprint() != null)
                .collect(Collectors.groupingBy(TransactionEntity::getSmsFingerprint));

        List<DuplicateGroupResponse> groups = new ArrayList<>();
        Set<UUID> exactGroupMemberIds = new HashSet<>();

        for (Map.Entry<String, List<TransactionEntity>> entry : byFingerprint.entrySet()) {
            if (entry.getValue().size() > 1) {
                List<TransactionEntity> sorted = entry.getValue().stream()
                        .sorted(Comparator.comparing(TransactionEntity::getCreatedAt))
                        .toList();
                groups.add(new DuplicateGroupResponse(
                        "exact", entry.getKey(), sorted.stream().map(TransactionResponse::from).toList()));
                sorted.forEach(t -> exactGroupMemberIds.add(t.getId()));
            }
        }

        record ContentKey(BigDecimal amount, LocalDate date, String note) {
        }

        Map<ContentKey, List<TransactionEntity>> byContent = all.stream()
                .filter(t -> !exactGroupMemberIds.contains(t.getId()))
                .collect(Collectors.groupingBy(t -> new ContentKey(t.getAmount(), t.getTransactionDate(), t.getNote())));

        for (List<TransactionEntity> candidates : byContent.values()) {
            if (candidates.size() > 1) {
                List<TransactionEntity> sorted = candidates.stream()
                        .sorted(Comparator.comparing(TransactionEntity::getCreatedAt))
                        .toList();
                groups.add(new DuplicateGroupResponse(
                        "possible_repeat", null, sorted.stream().map(TransactionResponse::from).toList()));
            }
        }

        return new DuplicatesResponse(groups);
    }

    /**
     * Removes rows the caller has confirmed are exact duplicate SMS imports: only ids that
     * belong to a group sharing one SMS fingerprint with at least one other row are removed, and
     * the oldest row in each such group is always kept. Writes a JSON backup of the user's
     * current transactions before deleting anything.
     *
     * @param userId  the owning user's id
     * @param request the ids to remove and the required confirmation flag
     * @return how many rows were deleted, and the backup file's name
     * @throws ResponseStatusException 400 if {@code confirm} is not true
     */
    @Transactional
    public DuplicateRemoveResponse removeDuplicates(UUID userId, DuplicateRemoveRequest request) {
        if (!request.confirm()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "confirm must be true");
        }

        List<UUID> requestedIds = request.transactionIds() == null ? List.of() : request.transactionIds();
        if (requestedIds.isEmpty()) {
            return new DuplicateRemoveResponse(0, null);
        }

        List<TransactionEntity> allUserTransactions = transactionRepository.findByUserIdAndDeletedFalse(userId);
        Map<String, List<TransactionEntity>> byFingerprint = allUserTransactions.stream()
                .filter(t -> t.getSmsFingerprint() != null)
                .collect(Collectors.groupingBy(TransactionEntity::getSmsFingerprint));

        List<TransactionEntity> candidates = requestedIds.stream()
                .map(id -> transactionRepository.findByIdAndUserId(id, userId))
                .flatMap(Optional::stream)
                .filter(t -> t.getSmsFingerprint() != null)
                .filter(t -> {
                    List<TransactionEntity> group = byFingerprint.get(t.getSmsFingerprint());
                    return group != null && group.size() > 1;
                })
                .toList();

        if (candidates.isEmpty()) {
            return new DuplicateRemoveResponse(0, null);
        }

        String backupFileName = writeBackup(userId, allUserTransactions);

        int deleted = 0;
        for (TransactionEntity candidate : candidates) {
            List<TransactionEntity> group = byFingerprint.get(candidate.getSmsFingerprint());
            TransactionEntity oldest = group.stream()
                    .min(Comparator.comparing(TransactionEntity::getCreatedAt))
                    .orElseThrow();
            if (candidate.getId().equals(oldest.getId())) {
                continue;
            }
            candidate.setDeleted(true);
            candidate.setUpdatedAt(Instant.now());
            transactionRepository.save(candidate);
            deleted++;
        }

        return new DuplicateRemoveResponse(deleted, backupFileName);
    }

    /**
     * Fires the (asynchronous, self-contained) notification rules once the save has committed.
     * A failure here is swallowed: a notification problem must never fail the user's save.
     */
    private void fireNotificationRules(TransactionEntity t) {
        Runnable fire = () -> {
            try {
                notificationRuleService.onTransactionSaved(t.getUserId(), t.getId(), t.getCategoryId(),
                        t.getType(), t.getAmount(), t.getTransactionDate());
            } catch (RuntimeException ignored) {
                // e.g. the async executor's queue is full; the save itself already succeeded
            }
        };
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    fire.run();
                }
            });
        } else {
            fire.run();
        }
    }

    private TransactionEntity buildEntity(UUID userId, TransactionRequest request) {
        return TransactionEntity.builder()
                .userId(userId)
                .categoryId(request.categoryId())
                .type(request.type())
                .amount(request.amount())
                .note(request.note())
                .payment(request.payment())
                .transactionDate(request.transactionDate())
                .build();
    }

    /**
     * Computes the SMS fingerprint for a transaction being created, or null if it wasn't
     * imported from SMS (any of the three fields missing).
     */
    private static String computeFingerprint(String smsSender, String smsBody, Long smsReceivedAtEpochMillis) {
        if (smsSender == null || smsBody == null || smsReceivedAtEpochMillis == null) {
            return null;
        }
        return FingerprintUtil.fingerprint(smsSender, smsBody, smsReceivedAtEpochMillis);
    }

    /**
     * Writes a JSON backup of this user's current (non-deleted) transactions to disk before a
     * duplicate-removal delete, so the deletion can be undone by hand if needed.
     *
     * @return the backup file's name, or null if it could not be written
     */
    private String writeBackup(UUID userId, List<TransactionEntity> transactions) {
        try {
            Path dir = Path.of(backupDir);
            Files.createDirectories(dir);
            String fileName = "transactions-" + userId + "-" + Instant.now().toEpochMilli() + ".json";
            Path file = dir.resolve(fileName);
            List<TransactionResponse> backup = transactions.stream().map(TransactionResponse::from).toList();
            objectMapper.writeValue(file.toFile(), backup);
            return fileName;
        } catch (IOException e) {
            throw new IllegalStateException("Could not write duplicate-removal backup", e);
        }
    }

    /**
     * Updates an existing transaction owned by the given user.
     *
     * @param userId        the owning user's id
     * @param transactionId the transaction to update
     * @param request       the new transaction fields
     * @return the updated transaction
     * @throws ResponseStatusException 404 if no such transaction exists for this user
     */
    public TransactionResponse update(UUID userId, UUID transactionId, TransactionRequest request) {
        TransactionEntity transaction = findOwned(userId, transactionId);
        transaction.setCategoryId(request.categoryId());
        transaction.setType(request.type());
        transaction.setAmount(request.amount());
        transaction.setNote(request.note());
        transaction.setPayment(request.payment());
        transaction.setTransactionDate(request.transactionDate());
        transaction.setUpdatedAt(Instant.now());
        transactionRepository.save(transaction);
        fireNotificationRules(transaction);
        return TransactionResponse.from(transaction);
    }

    /**
     * Merges duplicates: soft-deletes {@code removeIds} (never a physical delete) and bumps their
     * updatedAt so sync carries the deletion to other devices. Every id, including {@code keepId},
     * must be an existing (non-deleted) transaction of this user, otherwise nothing is changed.
     *
     * @return the ids that were removed
     * @throws ResponseStatusException 400 for an invalid id list, 404 if any id is not the user's
     */
    @Transactional
    public List<UUID> merge(UUID userId, UUID keepId, List<UUID> removeIds) {
        List<UUID> distinct = removeIds.stream().distinct().toList();
        if (distinct.isEmpty() || distinct.size() > 100 || distinct.contains(keepId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "removeIds must hold 1-100 ids and must not include keepId");
        }
        List<UUID> all = new ArrayList<>(distinct);
        all.add(keepId);
        List<TransactionEntity> owned = transactionRepository.findOwnedLive(userId, all);
        if (owned.size() != all.size()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "TransactionEntity not found");
        }
        Instant now = Instant.now();
        List<UUID> removed = new ArrayList<>();
        for (TransactionEntity t : owned) {
            if (!t.getId().equals(keepId)) {
                t.setDeleted(true);
                t.setUpdatedAt(now);
                transactionRepository.save(t);
                removed.add(t.getId());
            }
        }
        return removed;
    }

    /**
     * Soft-deletes a transaction owned by the given user.
     *
     * @param userId        the owning user's id
     * @param transactionId the transaction to delete
     * @throws ResponseStatusException 404 if no such transaction exists for this user
     */
    public void delete(UUID userId, UUID transactionId) {
        TransactionEntity transaction = findOwned(userId, transactionId);
        transaction.setDeleted(true);
        transaction.setUpdatedAt(Instant.now());
        transactionRepository.save(transaction);
    }

    /**
     * Summarizes income, expense, and per-category totals for the given user and month.
     *
     * @param userId the owning user's id
     * @param month  the month to summarize, in {@code YYYY-MM} format
     * @return the computed {@link SummaryResponse}
     * @throws ResponseStatusException 400 if the month is not in {@code YYYY-MM} format
     */
    public SummaryResponse summarize(UUID userId, String month) {
        YearMonth yearMonth = parseMonth(month);
        LocalDate from = yearMonth.atDay(1);
        LocalDate to = yearMonth.atEndOfMonth();

        var transactions = transactionRepository.findForSummary(userId, from, to);

        BigDecimal income = BigDecimal.ZERO;
        BigDecimal expense = BigDecimal.ZERO;
        Map<UUID, BigDecimal> byCategory = new HashMap<>();

        for (TransactionEntity transaction : transactions) {
            if ("income".equals(transaction.getType())) {
                income = income.add(transaction.getAmount());
            } else {
                expense = expense.add(transaction.getAmount());
            }
            byCategory.merge(transaction.getCategoryId(), transaction.getAmount(), BigDecimal::add);
        }

        return new SummaryResponse(month, income, expense, income.subtract(expense), byCategory);
    }

    private YearMonth parseMonth(String month) {
        try {
            return YearMonth.parse(month);
        } catch (DateTimeParseException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "month must be in YYYY-MM format");
        }
    }

    private TransactionEntity findOwned(UUID userId, UUID transactionId) {
        return transactionRepository.findByIdAndUserId(transactionId, userId)
                .filter(t -> !t.isDeleted())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "TransactionEntity not found"));
    }
}
