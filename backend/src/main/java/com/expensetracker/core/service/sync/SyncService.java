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
import com.expensetracker.common.util.TimeSupport;
import com.expensetracker.core.service.notification.NotificationRuleService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Service layer for pushing/pulling offline changes and exporting a full backup,
 * scoped to the authenticated user. Conflicts are resolved by last-write-wins on {@code updatedAt}.
 */
@Service
public class SyncService {

    private static final int MAX_PULL_LIMIT = 200;

    private final CategoryRepository categoryRepository;
    private final TransactionRepository transactionRepository;
    private final NotificationRuleService notificationRuleService;

    /**
     * Creates the service with its dependencies.
     *
     * @param categoryRepository      repository for persisted categories
     * @param transactionRepository   repository for persisted transactions
     * @param notificationRuleService rules that create notifications for newly saved transactions
     */
    public SyncService(CategoryRepository categoryRepository, TransactionRepository transactionRepository,
                       NotificationRuleService notificationRuleService) {
        this.categoryRepository = categoryRepository;
        this.transactionRepository = transactionRepository;
        this.notificationRuleService = notificationRuleService;
    }

    /**
     * Applies a batch of pushed category and transaction changes, resolving conflicts so the
     * record with the latest {@code updatedAt} wins.
     *
     * @param userId  the owning user's id
     * @param request the pushed categories and transactions
     * @return counts of applied versus conflict-skipped records
     */
    // A transaction can also introduce a new category during sync.
    @org.springframework.cache.annotation.CacheEvict(cacheNames = "categories", key = "#p0",
            condition = "#p1.categories()?.size() > 0 || #p1.transactions()?.size() > 0")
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
        List<TransactionEntity> created = new ArrayList<>();
        for (TransactionSyncItem item : nullToEmpty(request.transactions())) {
            ApplyOutcome outcome = applyTransaction(userId, item, created);
            switch (outcome) {
                case APPLIED -> transactionApplied++;
                case CONFLICT_SKIPPED -> transactionSkipped++;
                case DUPLICATE_SMS_SKIPPED -> transactionDuplicateSms++;
            }
        }

        fireNotificationRules(created);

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
        return pull(userId, since, null, null);
    }

    /**
     * Paged pull. Rows are ordered by (updatedAt, id) ascending and the page limit (default and max
     * {@value #MAX_PULL_LIMIT}) is shared: categories fill the page first, then transactions.
     * The opaque cursor is base64("&lt;updatedAt ISO&gt;|&lt;id&gt;|&lt;C or T&gt;") of the last row returned; the
     * C/T suffix says which table the row came from, so a C cursor resumes categories (then transactions
     * from {@code since}) and a T cursor resumes transactions only. {@code nextCursor} is null on the last page.
     *
     * @return the page, or null if the cursor is malformed
     */
    public SyncPullResponse pull(UUID userId, Instant since, Integer limit, String cursor) {
        int max = limit == null ? MAX_PULL_LIMIT : Math.min(Math.max(limit, 1), MAX_PULL_LIMIT);

        Instant cursorAt = null;
        UUID cursorId = null;
        char phase = 'C';
        if (cursor != null && !cursor.isBlank()) {
            try {
                String[] parts = new String(Base64.getUrlDecoder().decode(cursor), StandardCharsets.UTF_8)
                        .split("\\|");
                cursorAt = Instant.parse(parts[0]);
                cursorId = UUID.fromString(parts[1]);
                phase = parts[2].charAt(0);
                if (phase != 'C' && phase != 'T') {
                    return null;
                }
            } catch (RuntimeException e) {
                return null;
            }
        }

        Sort sort = Sort.by("updatedAt", "id");
        List<CategoryEntity> categories = List.of();
        String lastCursor = null;
        boolean hasMore = false;

        if (phase == 'C') {
            List<CategoryEntity> fetched = cursorAt == null
                    ? categoryRepository.findByUserIdAndUpdatedAtAfter(userId, since, PageRequest.of(0, max + 1, sort))
                    : categoryRepository.findSyncPageAfterCursor(userId, cursorAt, cursorId, PageRequest.of(0, max + 1, sort));
            hasMore = fetched.size() > max;
            categories = hasMore ? fetched.subList(0, max) : fetched;
            if (!categories.isEmpty()) {
                CategoryEntity last = categories.get(categories.size() - 1);
                lastCursor = encode(last.getUpdatedAt(), last.getId(), 'C');
            }
        }

        List<TransactionEntity> transactions = List.of();
        if (!hasMore) {
            int remaining = max - categories.size();
            if (remaining > 0 || phase == 'C') {
                Pageable page = PageRequest.of(0, remaining + 1, sort);
                List<TransactionEntity> fetched = phase == 'T'
                        ? transactionRepository.findSyncPageAfterCursor(userId, cursorAt, cursorId, page)
                        : transactionRepository.findByUserIdAndUpdatedAtAfter(userId, since, page);
                hasMore = fetched.size() > remaining;
                transactions = hasMore ? fetched.subList(0, remaining) : fetched;
                if (!transactions.isEmpty()) {
                    TransactionEntity last = transactions.get(transactions.size() - 1);
                    lastCursor = encode(last.getUpdatedAt(), last.getId(), 'T');
                }
            }
        }
        // hasMore with no rows taken can only happen if categories filled the page exactly: lastCursor is then
        // the last category (C), and the next page resumes with transactions.

        List<CategorySyncItem> categoryItems = categories.stream()
                .map(c -> new CategorySyncItem(c.getId(), c.getName(), c.getType(), c.isDeleted(), c.getUpdatedAt(), c.getIcon(),c.getColor()))
                .toList();
        List<TransactionSyncItem> transactionItems = transactions.stream()
                .map(t -> new TransactionSyncItem(
                        t.getId(), t.getCategoryId(), t.getType(), t.getAmount(), t.getNote(), t.getPayment(),
                        t.getTransactionDate(), t.isDeleted(), t.getUpdatedAt(),
                        t.getReceiptData(), t.getReceiptMimeType(),
                        null, null, null, null
                ))
                .toList();

        return new SyncPullResponse(categoryItems, transactionItems, Instant.now(), hasMore ? lastCursor : null);
    }

    private SyncPullResponse pullAll(UUID userId, Instant since) {
        List<CategorySyncItem> categoryItems = categoryRepository.findByUserIdAndUpdatedAtAfter(userId, since).stream()
                .map(c -> new CategorySyncItem(c.getId(), c.getName(), c.getType(), c.isDeleted(), c.getUpdatedAt(), c.getIcon(),c.getColor()))
                .toList();
        List<TransactionSyncItem> transactionItems = transactionRepository.findByUserIdAndUpdatedAtAfter(userId, since).stream()
                .map(t -> new TransactionSyncItem(
                        t.getId(), t.getCategoryId(), t.getType(), t.getAmount(), t.getNote(), t.getPayment(),
                        t.getTransactionDate(), t.isDeleted(), t.getUpdatedAt(),
                        t.getReceiptData(), t.getReceiptMimeType(),
                        null, null, null, null
                ))
                .toList();
        return new SyncPullResponse(categoryItems, transactionItems, Instant.now(), null);
    }

    private static String encode(Instant updatedAt, UUID id, char phase) {
        return Base64.getUrlEncoder().withoutPadding()
                .encodeToString((updatedAt + "|" + id + "|" + phase).getBytes(StandardCharsets.UTF_8));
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
                category.setIcon(item.icon());
                if (item.color()!=null) category.setColor(item.color());
            }
            category.setUpdatedAt(Instant.now());
            categoryRepository.save(category);
            return true;
        }

        if (item.deleted()) {
            return false;
        }

        UUID newId = item.id() != null ? item.id() : UUID.randomUUID();
        categoryRepository.save(CategoryEntity.builder().id(newId).userId(userId).name(item.name()).type(item.type()).icon(item.icon()).color(item.color()).build());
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

    private ApplyOutcome applyTransaction(UUID userId, TransactionSyncItem item, List<TransactionEntity> created) {
        // A row missing a required field can never be stored; skip it so it cannot fail the whole batch.
        if (item.updatedAt() == null
                || (!item.deleted() && (item.type() == null || item.amount() == null || item.transactionDate() == null))) {
            return ApplyOutcome.CONFLICT_SKIPPED;
        }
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
                transaction.setCategoryId(resolveCategoryId(userId, item));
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
                .categoryId(resolveCategoryId(userId, item))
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
        created.add(transaction);
        return ApplyOutcome.APPLIED;
    }

    /**
     * The category to store for a pushed transaction: the one sent if it exists for this user, otherwise the
     * user's "Other" category of that type, otherwise any category of that type, otherwise a new "Other".
     * The app sends a null/unknown category id when a local category cannot be matched, and the column is
     * NOT NULL, so without this fallback that single row made the whole batch fail with a 500.
     */
    private UUID resolveCategoryId(UUID userId, TransactionSyncItem item) {
        if (item.categoryId() != null && categoryRepository.findByIdAndUserId(item.categoryId(), userId).isPresent()) {
            return item.categoryId();
        }
        String type = item.type();
        // The app's local category ids are not the server's ids, so match (or create) the category by name.
        String name = item.categoryName() == null ? "" : item.categoryName().trim();
        if (!name.isEmpty()) {
            return categoryRepository
                    .findFirstByUserIdAndNameIgnoreCaseAndTypeIgnoreCaseAndDeletedFalseOrderByCreatedAtAsc(userId, name, type)
                    .map(CategoryEntity::getId)
                    .orElseGet(() -> categoryRepository.save(CategoryEntity.builder()
                            .userId(userId).name(name).type(type).build()).getId());
        }
        return categoryRepository
                .findFirstByUserIdAndNameIgnoreCaseAndTypeIgnoreCaseAndDeletedFalseOrderByCreatedAtAsc(userId, "Other", type)
                .or(() -> categoryRepository.findFirstByUserIdAndTypeIgnoreCaseAndDeletedFalseOrderByCreatedAtAsc(userId, type))
                .map(CategoryEntity::getId)
                .orElseGet(() -> categoryRepository.save(CategoryEntity.builder()
                        .userId(userId).name("Other").type(type).build()).getId());
    }

    /**
     * Fires the notification rules for newly created, recent transactions once the push has committed.
     * Old rows (first-sync backfill) are skipped so a bulk push never floods the user with alerts, and
     * a failure here is swallowed: notifications must never fail a sync.
     */
    private void fireNotificationRules(List<TransactionEntity> created) {
        java.time.LocalDate cutoff = TimeSupport.today().minusDays(2);
        List<TransactionEntity> recent = created.stream()
                .filter(t -> t.getTransactionDate() != null && !t.getTransactionDate().isBefore(cutoff))
                .toList();
        if (recent.isEmpty()) {
            return;
        }
        Runnable fire = () -> {
            for (TransactionEntity t : recent) {
                try {
                    notificationRuleService.onTransactionSaved(t.getUserId(), t.getId(), t.getCategoryId(),
                            t.getType(), t.getAmount(), t.getTransactionDate());
                } catch (RuntimeException ignored) {
                    // the sync itself already succeeded
                }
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
