package com.expensetracker.core.service.captured;

import com.expensetracker.api.rest.captured.dto.CapturedPaymentItem;
import com.expensetracker.api.rest.captured.dto.CapturedPaymentsPage;
import com.expensetracker.api.rest.collection.dto.PushCollectionResponse;
import com.expensetracker.domain.entity.captured.CapturedPaymentEntity;
import com.expensetracker.domain.repository.captured.CapturedPaymentRepository;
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

/** Server copy of captured Paytm payments. Same rule as daily collection: newer updatedAt wins. */
@Service
public class CapturedPaymentService {

    private static final int PAGE_SIZE = 500;
    private static final UUID ZERO_ID = new UUID(0L, 0L);

    private final CapturedPaymentRepository repository;

    public CapturedPaymentService(CapturedPaymentRepository repository) {
        this.repository = repository;
    }

    @Transactional
    public PushCollectionResponse push(UUID userId, List<CapturedPaymentItem> items) {
        int applied = 0;
        int unchanged = 0;
        for (CapturedPaymentItem item : items) {
            boolean changed;
            try {
                changed = upsert(userId, item);
            } catch (DataIntegrityViolationException raceLost) {
                changed = upsert(userId, item);
            }
            if (changed) applied++;
            else unchanged++;
        }
        return new PushCollectionResponse(applied, unchanged);
    }

    private boolean upsert(UUID userId, CapturedPaymentItem item) {
        Optional<CapturedPaymentEntity> existing = repository.findByUserIdAndFingerprint(userId, item.fingerprint());
        if (existing.isEmpty()) {
            existing = repository.findByUserIdAndClientId(userId, item.clientId());
        }
        Instant deletedAt = item.deleted() ? item.updatedAt() : null;
        String merchant = item.merchant() == null ? "" : item.merchant();
        if (existing.isEmpty()) {
            CapturedPaymentEntity created = new CapturedPaymentEntity(userId, item.clientId(), item.fingerprint(),
                    item.type(), item.amountPaise(), merchant, item.occurredAt(), item.imported(), item.updatedAt());
            created.apply(item.clientId(), item.fingerprint(), item.type(), item.amountPaise(), merchant,
                    item.occurredAt(), item.imported(), item.updatedAt(), deletedAt);
            repository.saveAndFlush(created);
            return true;
        }
        CapturedPaymentEntity row = existing.get();
        if (!item.updatedAt().isAfter(row.getUpdatedAt())) {
            return false;
        }
        row.apply(item.clientId(), item.fingerprint(), item.type(), item.amountPaise(), merchant,
                item.occurredAt(), item.imported(), item.updatedAt(), deletedAt);
        repository.saveAndFlush(row);
        return true;
    }

    /** One page of rows changed after the cursor, oldest first. Deleted rows are included. */
    public CapturedPaymentsPage pull(UUID userId, String cursor) {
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
        List<CapturedPaymentEntity> rows = repository.findAfter(userId, after, afterId, PageRequest.of(0, PAGE_SIZE));
        List<CapturedPaymentItem> items = rows.stream().map(CapturedPaymentService::toItem).toList();
        String next = null;
        if (rows.size() == PAGE_SIZE) {
            CapturedPaymentEntity last = rows.get(rows.size() - 1);
            next = last.getUpdatedAt() + "|" + last.getId();
        }
        return new CapturedPaymentsPage(items, next, Instant.now());
    }

    /** Live rows: count and newest change. */
    @Transactional(readOnly = true)
    public Object[] summarize(UUID userId) {
        return repository.summarize(userId).get(0);
    }

    private static CapturedPaymentItem toItem(CapturedPaymentEntity e) {
        return new CapturedPaymentItem(e.getClientId(), e.getFingerprint(), e.getType(), e.getAmountPaise(),
                e.getMerchant(), e.getOccurredAt(), e.isImported(), e.getUpdatedAt(), e.getDeletedAt() != null);
    }
}
