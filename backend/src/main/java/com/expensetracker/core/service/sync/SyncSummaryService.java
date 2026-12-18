package com.expensetracker.core.service.sync;

import com.expensetracker.api.rest.collection.dto.TableSummary;
import com.expensetracker.api.rest.sync.dto.SyncSummaryResponse;
import com.expensetracker.core.service.captured.CapturedPaymentService;
import com.expensetracker.core.service.collection.DailyCollectionService;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Counts live rows per synced table so the phone can check the cloud copy matches what it holds. */
@Service
public class SyncSummaryService {

    private final EntityManager em;
    private final DailyCollectionService dailyCollectionService;
    private final CapturedPaymentService capturedPaymentService;

    public SyncSummaryService(EntityManager em, DailyCollectionService dailyCollectionService,
                              CapturedPaymentService capturedPaymentService) {
        this.em = em;
        this.dailyCollectionService = dailyCollectionService;
        this.capturedPaymentService = capturedPaymentService;
    }

    @Transactional(readOnly = true)
    public SyncSummaryResponse summarize(UUID userId) {
        Object[] tx = singleRow(em.createQuery(
                "SELECT COUNT(t), COALESCE(SUM(t.amount), 0), MAX(t.updatedAt) FROM TransactionEntity t "
                        + "WHERE t.userId = :userId AND t.deleted = false")
                .setParameter("userId", userId)
                .getResultList());
        Object[] categories = singleRow(em.createQuery(
                "SELECT COUNT(c), MAX(c.updatedAt) FROM CategoryEntity c "
                        + "WHERE c.userId = :userId AND c.deleted = false")
                .setParameter("userId", userId)
                .getResultList());
        Object[] daily = dailyCollectionService.summarize(userId);
        Object[] captured = capturedPaymentService.summarize(userId);

        return new SyncSummaryResponse(
                new TableSummary(toLong(tx[0]), toBigDecimal(tx[1]), toInstant(tx[2])),
                new TableSummary(toLong(categories[0]), BigDecimal.ZERO, toInstant(categories[1])),
                // daily_collection stores paise; the summary reports rupees like the transactions table.
                new TableSummary(toLong(daily[0]), BigDecimal.valueOf(toLong(daily[1]), 2), toInstant(daily[2])),
                new TableSummary(toLong(captured[0]), BigDecimal.ZERO, toInstant(captured[1])),
                Instant.now());
    }

    private static Object[] singleRow(List<?> rows) {
        return (Object[]) rows.get(0);
    }

    private static long toLong(Object value) {
        return value == null ? 0L : ((Number) value).longValue();
    }

    private static BigDecimal toBigDecimal(Object value) {
        return value == null ? BigDecimal.ZERO : new BigDecimal(value.toString());
    }

    private static Instant toInstant(Object value) {
        return value instanceof Instant instant ? instant : null;
    }
}
