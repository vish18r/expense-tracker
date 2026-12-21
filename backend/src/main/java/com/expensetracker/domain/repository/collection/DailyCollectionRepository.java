package com.expensetracker.domain.repository.collection;

import com.expensetracker.domain.entity.collection.DailyCollectionEntity;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface DailyCollectionRepository extends JpaRepository<DailyCollectionEntity, UUID> {

    Optional<DailyCollectionEntity> findByUserIdAndFingerprint(UUID userId, String fingerprint);

    Optional<DailyCollectionEntity> findByUserIdAndClientId(UUID userId, UUID clientId);

    /** Rows changed after the cursor (updatedAt, id), oldest first, deleted rows included. */
    @Query("select d from DailyCollectionEntity d where d.userId in :users and "
            + "(d.updatedAt > :after or (d.updatedAt = :after and d.id > :afterId)) "
            + "order by d.updatedAt asc, d.id asc")
    List<DailyCollectionEntity> findAfter(@Param("users") List<UUID> users, @Param("after") Instant after,
                                          @Param("afterId") UUID afterId, Pageable page);

    @Query("select count(d), coalesce(sum(d.amountPaise), 0), max(d.updatedAt) from DailyCollectionEntity d "
            + "where d.userId = :userId and d.deletedAt is null")
    List<Object[]> summarize(@Param("userId") UUID userId);
}
