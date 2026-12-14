package com.expensetracker.domain.repository.ledger;

import com.expensetracker.domain.entity.ledger.LedgerDirection;
import com.expensetracker.domain.entity.ledger.LedgerEntryEntity;
import com.expensetracker.domain.entity.ledger.LedgerEventType;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

/**
 * Append-only access to the ledger. This deliberately extends {@link Repository}, not JpaRepository: there is
 * no update or delete method to call. Nullable filters are passed as a boolean flag plus a non-null placeholder
 * so no null parameter is ever bound (PostgreSQL cannot infer the type of an untyped null).
 */
public interface LedgerEntryRepository extends Repository<LedgerEntryEntity, UUID> {

    LedgerEntryEntity saveAndFlush(LedgerEntryEntity entry);

    Optional<LedgerEntryEntity> findById(UUID id);

    Optional<LedgerEntryEntity> findByIdempotencyKey(String idempotencyKey);

    boolean existsByReversesEntryId(UUID reversesEntryId);

    long count();

    /**
     * Anonymises a deleted account's entries: sets entered_by to NULL and changes nothing else. This is the single
     * UPDATE the PostgreSQL trigger (Flyway V10) allows; the money record itself is never altered or removed.
     */
    @Transactional
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = "UPDATE ledger_entries SET entered_by = NULL WHERE entered_by = :userId", nativeQuery = true)
    int anonymiseEnteredBy(@Param("userId") UUID userId);

    @Query("SELECT e FROM LedgerEntryEntity e WHERE e.occurredAt >= :from AND e.occurredAt < :to "
            + "AND (:allUsers = true OR e.enteredBy = :user) "
            + "AND (:allTypes = true OR e.eventType = :eventType) "
            + "ORDER BY e.occurredAt DESC, e.entryNumber DESC")
    Page<LedgerEntryEntity> search(@Param("from") Instant from, @Param("to") Instant to,
                                   @Param("allUsers") boolean allUsers, @Param("user") UUID user,
                                   @Param("allTypes") boolean allTypes, @Param("eventType") LedgerEventType eventType,
                                   Pageable pageable);

    /** Which of the given entries have already been reversed. */
    @Query("SELECT r.reversesEntryId FROM LedgerEntryEntity r WHERE r.reversesEntryId IN :ids")
    Set<UUID> findReversedIds(@Param("ids") Collection<UUID> ids);

    /** Rows of [eventType, reversedEventType, direction, count, sum] for the window and scope. */
    @Query("SELECT e.eventType, e.reversedEventType, e.direction, COUNT(e), COALESCE(SUM(e.amount), 0) "
            + "FROM LedgerEntryEntity e WHERE e.occurredAt >= :from AND e.occurredAt < :to "
            + "AND (:allUsers = true OR e.enteredBy = :user) "
            + "GROUP BY e.eventType, e.reversedEventType, e.direction")
    List<Object[]> totalsByEventType(@Param("from") Instant from, @Param("to") Instant to,
                                     @Param("allUsers") boolean allUsers, @Param("user") UUID user);

    /** Rows of [enteredBy, eventType, reversedEventType, direction, count, sum] for the window (all users). */
    @Query("SELECT e.enteredBy, e.eventType, e.reversedEventType, e.direction, COUNT(e), COALESCE(SUM(e.amount), 0) "
            + "FROM LedgerEntryEntity e WHERE e.occurredAt >= :from AND e.occurredAt < :to "
            + "GROUP BY e.enteredBy, e.eventType, e.reversedEventType, e.direction")
    List<Object[]> totalsByUser(@Param("from") Instant from, @Param("to") Instant to);

    /** Number of sale credits in the window that have not been reversed. */
    @Query("SELECT COUNT(e) FROM LedgerEntryEntity e WHERE e.occurredAt >= :from AND e.occurredAt < :to "
            + "AND e.eventType IN :saleTypes AND e.direction = :credit "
            + "AND (:allUsers = true OR e.enteredBy = :user) "
            + "AND NOT EXISTS (SELECT 1 FROM LedgerEntryEntity r WHERE r.reversesEntryId = e.id)")
    long countLiveSales(@Param("from") Instant from, @Param("to") Instant to,
                        @Param("saleTypes") Collection<LedgerEventType> saleTypes,
                        @Param("credit") LedgerDirection credit,
                        @Param("allUsers") boolean allUsers, @Param("user") UUID user);
}
