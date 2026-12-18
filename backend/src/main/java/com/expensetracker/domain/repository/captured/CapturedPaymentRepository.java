package com.expensetracker.domain.repository.captured;

import com.expensetracker.domain.entity.captured.CapturedPaymentEntity;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CapturedPaymentRepository extends JpaRepository<CapturedPaymentEntity, UUID> {

    Optional<CapturedPaymentEntity> findByUserIdAndFingerprint(UUID userId, String fingerprint);

    Optional<CapturedPaymentEntity> findByUserIdAndClientId(UUID userId, UUID clientId);

    @Query("select count(c), max(c.updatedAt) from CapturedPaymentEntity c "
            + "where c.userId = :userId and c.deletedAt is null")
    List<Object[]> summarize(@Param("userId") UUID userId);

    @Query("select c from CapturedPaymentEntity c where c.userId = :userId and "
            + "(c.updatedAt > :after or (c.updatedAt = :after and c.id > :afterId)) "
            + "order by c.updatedAt asc, c.id asc")
    List<CapturedPaymentEntity> findAfter(@Param("userId") UUID userId, @Param("after") Instant after,
                                          @Param("afterId") UUID afterId, Pageable page);
}
