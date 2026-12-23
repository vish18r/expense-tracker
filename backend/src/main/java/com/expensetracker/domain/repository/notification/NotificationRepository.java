package com.expensetracker.domain.repository.notification;

import com.expensetracker.domain.entity.notification.NotificationEntity;
import java.time.Instant;
import java.util.Collection;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface NotificationRepository extends JpaRepository<NotificationEntity, UUID> {

    Page<NotificationEntity> findByUserIdAndDismissedAtIsNullOrderByCreatedAtDescIdDesc(UUID userId, Pageable pageable);

    Page<NotificationEntity> findByUserIdAndDismissedAtIsNullAndTypeInOrderByCreatedAtDescIdDesc(UUID userId,
                                                                       Collection<NotificationEntity.Type> types,
                                                                       Pageable pageable);

    boolean existsByIdAndUserId(UUID id, UUID userId);

    @Modifying
    @Query("UPDATE NotificationEntity n SET n.dismissedAt=:now WHERE n.userId=:owner AND n.id=:id AND n.dismissedAt IS NULL")
    int dismiss(@Param("owner") UUID owner, @Param("id") UUID id, @Param("now") Instant now);

    boolean existsByUserIdAndDedupKey(UUID userId, String dedupKey);

    long countByUserIdAndReadAtIsNullAndDismissedAtIsNull(UUID userId);

    @Modifying
    @Query("UPDATE NotificationEntity n SET n.readAt = :now WHERE n.id = :id AND n.userId = :userId AND n.dismissedAt IS NULL AND n.readAt IS NULL")
    int markRead(@Param("id") UUID id, @Param("userId") UUID userId, @Param("now") Instant now);

    @Modifying
    @Query("UPDATE NotificationEntity n SET n.readAt = :now WHERE n.userId = :userId AND n.dismissedAt IS NULL AND n.readAt IS NULL")
    int markAllRead(@Param("userId") UUID userId, @Param("now") Instant now);
}
