package com.expensetracker.core.service.collection;

import com.expensetracker.api.rest.collection.dto.CollectionItem;
import com.expensetracker.api.rest.collection.dto.PullCollectionResponse;
import com.expensetracker.api.rest.collection.dto.PushCollectionResponse;
import com.expensetracker.domain.entity.collection.DailyCollectionEntity;
import com.expensetracker.domain.repository.collection.DailyCollectionRepository;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Server copy of the Daily collection. A payment is identified by (user, fingerprint), so sending the same
 * payment twice keeps one row. For an existing row, the version with the newer updatedAt wins.
 */
@Service
public class DailyCollectionService {

    private static final int PAGE_SIZE = 500;
    private static final UUID ZERO_ID = new UUID(0L, 0L);

    private final DailyCollectionRepository repository;

    public DailyCollectionService(DailyCollectionRepository repository) {
        this.repository = repository;
    }

    @Transactional
    public PushCollectionResponse push(UUID userId, List<CollectionItem> items) {
        int applied = 0;
        int unchanged = 0;
        for (CollectionItem item : items) {
            boolean changed;
            try {
                changed = upsert(userId, item);
            } catch (DataIntegrityViolationException raceLost) {
                // Another request saved the same payment first; the retry sees that row and applies the same rule.
                changed = upsert(userId, item);
            }
            if (changed) applied++;
            else unchanged++;
        }
        return new PushCollectionResponse(applied, unchanged);
    }

    private boolean upsert(UUID userId, CollectionItem item) {
        Optional<DailyCollectionEntity> existing = repository.findByUserIdAndFingerprint(userId, item.fingerprint());
        if (existing.isEmpty()) {
            existing = repository.findByUserIdAndClientId(userId, item.clientId());
        }
        Instant deletedAt = item.deleted() ? item.updatedAt() : null;
        if (existing.isEmpty()) {
            DailyCollectionEntity created = new DailyCollectionEntity(userId, item.clientId(), item.fingerprint(),
                    item.source(), item.amountPaise(), item.payerName() == null ? "" : item.payerName(),
                    item.eventType(), item.occurredAt(), item.updatedAt());
            created.apply(item.clientId(), item.source(), item.amountPaise(), created.getPayerName(),
                    item.eventType(), item.occurredAt(), item.updatedAt(), deletedAt);
            repository.saveAndFlush(created);
            return true;
        }
        DailyCollectionEntity row = existing.get();
        if (!item.updatedAt().isAfter(row.getUpdatedAt())) {
            return false;
        }
        row.apply(item.clientId(), item.source(), item.amountPaise(),
                item.payerName() == null ? "" : item.payerName(), item.eventType(), item.occurredAt(),
                item.updatedAt(), deletedAt);
        repository.saveAndFlush(row);
        return true;
    }

    /** One page of rows changed after the cursor, oldest first. Deleted rows are included so deletes sync. */
    public PullCollectionResponse pull(UUID userId, String cursor) {
        Instant after = Instant.EPOCH;
        UUID afterId = ZERO_ID;
        if (cursor != null && !cursor.isBlank()) {
            String[] parts = cursor.split("\\|", 2);
            try {
                after = Instant.parse(parts[0]);
                afterId = UUID.fromString(parts[1]);
            } catch (RuntimeException badCursor) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "cursor is not valid");
            }
        }
        List<DailyCollectionEntity> rows = repository.findAfter(userId, after, afterId, PageRequest.of(0, PAGE_SIZE));
        List<CollectionItem> items = rows.stream().map(DailyCollectionService::toItem).toList();
        String next = null;
        if (rows.size() == PAGE_SIZE) {
            DailyCollectionEntity last = rows.get(rows.size() - 1);
            next = last.getUpdatedAt() + "|" + last.getId();
        }
        return new PullCollectionResponse(items, next, Instant.now());
    }

    /** Live rows only: count, sum of amounts in paise, newest change. */
    public Object[] summarize(UUID userId) {
        return repository.summarize(userId).get(0);
    }

    private static CollectionItem toItem(DailyCollectionEntity e) {
        return new CollectionItem(e.getClientId(), e.getFingerprint(), e.getSource(), e.getAmountPaise(),
                e.getPayerName(), e.getEventType(), e.getOccurredAt(), e.getUpdatedAt(), e.getDeletedAt() != null);
    }
}
