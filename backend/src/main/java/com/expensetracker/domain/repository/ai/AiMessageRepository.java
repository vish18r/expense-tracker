package com.expensetracker.domain.repository.ai;

import com.expensetracker.domain.entity.ai.AiMessageEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import java.time.Instant;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AiMessageRepository extends JpaRepository<AiMessageEntity, UUID> {

    List<AiMessageEntity> findByUserIdOrderByCreatedAtDesc(UUID userId, Pageable pageable);

    /** Deletes every message older than the cutoff (retention). Returns how many rows were removed. */
    @Modifying
    @Query("DELETE FROM AiMessageEntity m WHERE m.createdAt < :cutoff")
    int deleteOlderThan(@Param("cutoff") Instant cutoff);
}
