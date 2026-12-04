package com.expensetracker.core.service.sync;

import com.expensetracker.domain.entity.category.CategoryEntity;
import com.expensetracker.domain.repository.category.CategoryRepository;
import com.expensetracker.api.rest.category.dto.CategoryResponse;
import com.expensetracker.api.rest.sync.dto.BackupResponse;
import com.expensetracker.api.rest.sync.dto.CategorySyncItem;
import com.expensetracker.api.rest.sync.dto.SyncPullResponse;
import com.expensetracker.api.rest.sync.dto.SyncPushRequest;
import com.expensetracker.api.rest.sync.dto.SyncPushResponse;
import com.expensetracker.api.rest.sync.dto.TransactionSyncItem;
import com.expensetracker.domain.entity.transaction.TransactionEntity;
import com.expensetracker.domain.repository.transaction.TransactionRepository;
import com.expensetracker.api.rest.transaction.dto.TransactionResponse;
import com.expensetracker.common.util.FingerprintUtil;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Service layer for pushing/pulling offline changes and exporting a full backup,
 * scoped to the authenticated user. Conflicts are resolved by last-write-wins on {@code updatedAt}.
 */
@Service
public class SyncService {

    private final CategoryRepository categoryRepository;
    private final TransactionRepository transactionRepository;

    /**
     * Creates the service with its repository dependencies.
     *
     * @param categoryRepository    repository for persisted categories
     * @param transactionRepository repository for persisted transactions
     */
    public SyncService(CategoryRepository categoryRepository, TransactionRepository transactionRepository) {
        this.categoryRepository = categoryRepository;
        this.transactionRepository = transactionRepository;
    }

    /**
     * Applies a batch of pushed category and transaction changes, resolving conflicts so the
     * record with the latest {@code updatedAt} wins.
     *
     * @param userId  the owning user's id
     * @param request the pushed categories and transactions
     * @return counts of applied versus conflict-skipped records
     */
    @Transactional
    public SyncPushResponse push(UUID userId, SyncPushRequest request) {
        int categoryApplied = 0;
        int categorySkipped = 0;
        for (CategorySyncItem item : nullToEmpty(request.categories())) {
            if (applyCategory(userId, item)) {
                categoryApplied++;
            } else {
                categorySkipped++;
            }
        }

        int transactionApplied = 0;
        int transactionSkipped = 0;
        int transactionDuplicateSms = 0;
        for (TransactionSyncItem item : nullToEmpty(request.transactions())) {
            ApplyOutcome outcome = applyTransaction(userId, item);
            switch (outcome) {
                case APPLIED -> transactionApplied++;
                case CONFLICT_SKIPPED -> transactionSkipped++;
                case DUPLICATE_SMS_SKIPPED -> transactionDuplicateSms++;
            }
        }

        return new SyncPushResponse(
                categoryApplied + transactionApplied,
                categorySkipped + transactionSkipped,
                transactionDuplicateSms
        );
    }

    /**
     * Fetches all category and transaction changes made after the given instant.
     *
     * @param userId the owning user's id
     * @param since  the lower bound (exclusive) on last-updated time
     * @return the matching changes, plus the server's current time
     */
    public SyncPullResponse pull(UUID userId, Instant since) {
        List<CategorySyncItem> categories = categoryRepository.findByUserIdAndUpdatedAtAfter(userId, since).stream()
                .map(c -> new CategorySyncItem(c.getId(), c.getName(), c.getType(), c.isDeleted(), c.getUpdatedAt()))
                .toList();

        List<TransactionSyncItem> transactions = transactionRepository
                .findByUserIdAndUpdatedAtAfter(userId, since).stream()
                .map(t -> new TransactionSyncItem(
                        t.getId(), t.getCategoryId(), t.getType(), t.getAmount(), t.getNote(), t.getPayment(),
                        t.getTransactionDate(), t.isDeleted(), t.getUpdatedAt(),
                        t.getReceiptData(), t.getReceiptMimeType(),
                        null, null, null
                ))
                .toList();

        return new SyncPullResponse(categories, transactions, Instant.now());
    }

    /**
     * Exports all of the user's current (non-deleted) categories and transactions.
     *
     * @param userId the owning user's id
     * @return the full backup payload
     */
    public BackupResponse backup(UUID userId) {
        List<CategoryResponse> categories = categoryRepository.findByUserIdAndDeletedFalse(userId).stream()
                .map(CategoryResponse::from)
                .toList();

        List<TransactionResponse> transactions = transactionRepository.findByUserIdAndDeletedFalse(userId).stream()
                .map(TransactionResponse::from)
                .toList();

        return new BackupResponse(categories, transactions, Instant.now());
    }

    private boolean applyCategory(UUID userId, CategorySyncItem item) {
        Optional<CategoryEntity> existing = item.id() != null
                ? categoryRepository.findByIdAndUserId(item.id(), userId)
                : Optional.empty();

        if (existing.isPresent()) {
            CategoryEntity category = existing.get();
            if (!item.updatedAt().isAfter(category.getUpdatedAt())) {
                return false;
            }
            if (item.deleted()) {
                category.setDeleted(true);
            } else {
                category.setName(item.name());
                category.setType(item.type());
            }
            category.setUpdatedAt(Instant.now());
            categoryRepository.save(category);
            return true;
        }

        if (item.deleted()) {
            return false;
        }

        UUID newId = item.id() != null ? item.id() : UUID.randomUUID();
        categoryRepository.save(CategoryEntity.builder().id(newId).userId(userId).name(item.name()).type(item.type()).build());
        return true;
    }

    /** Outcome of applying one pushed transaction, for the push summary's per-reason counts. */
    private enum ApplyOutcome {
        APPLIED,
        /** A newer server-side change already won the last-write-wins conflict. */
        CONFLICT_SKIPPED,
        /** This is a brand-new row, but its SMS fingerprint matches one this user already has. */
        DUPLICATE_SMS_SKIPPED
    }

    private ApplyOutcome applyTransaction(UUID userId, TransactionSyncItem item) {
        Optional<TransactionEntity> existing = item.id() != null
                ? transactionRepository.findByIdAndUserId(item.id(), userId)
                : Optional.empty();

        if (existing.isPresent()) {
            TransactionEntity transaction = existing.get();
            if (!item.updatedAt().isAfter(transaction.getUpdatedAt())) {
                return ApplyOutcome.CONFLICT_SKIPPED;
            }
            if (item.deleted()) {
                transaction.setDeleted(true);
            } else {
                transaction.setCategoryId(item.categoryId());
                transaction.setType(item.type());
                transaction.setAmount(item.amount());
                transaction.setNote(item.note());
                transaction.setPayment(item.payment());
                transaction.setTransactionDate(item.transactionDate());
                transaction.setReceiptData(item.receiptData());
                transaction.setReceiptMimeType(item.receiptMimeType());
            }
            transaction.setUpdatedAt(Instant.now());
            transactionRepository.save(transaction);
            return ApplyOutcome.APPLIED;
        }

        if (item.deleted()) {
            return ApplyOutcome.CONFLICT_SKIPPED;
        }

        String fingerprint = computeFingerprint(item.smsSender(), item.smsBody(), item.smsReceivedAtEpochMillis());
        if (fingerprint != null
                && transactionRepository.existsByUserIdAndDeletedFalseAndSmsFingerprint(userId, fingerprint)) {
            return ApplyOutcome.DUPLICATE_SMS_SKIPPED;
        }

        UUID newId = item.id() != null ? item.id() : UUID.randomUUID();
        TransactionEntity transaction = TransactionEntity.builder()
                .id(newId)
                .userId(userId)
                .categoryId(item.categoryId())
                .type(item.type())
                .amount(item.amount())
                .note(item.note())
                .payment(item.payment())
                .transactionDate(item.transactionDate())
                .build();
        transaction.setReceiptData(item.receiptData());
        transaction.setReceiptMimeType(item.receiptMimeType());
        if (fingerprint != null) {
            transaction.setSmsFingerprint(fingerprint);
            transaction.setSmsReceivedAt(Instant.ofEpochMilli(item.smsReceivedAtEpochMillis()));
            transaction.setSmsSender(item.smsSender());
        }
        transactionRepository.save(transaction);
        return ApplyOutcome.APPLIED;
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

    private static <T> List<T> nullToEmpty(List<T> list) {
        return list == null ? List.of() : list;
    }
}
