package com.expensetracker.domain.repository.ai;

import com.expensetracker.domain.entity.ai.AiMessageEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AiMessageRepository extends JpaRepository<AiMessageEntity, UUID> {

    List<AiMessageEntity> findByUserIdOrderByCreatedAtDesc(UUID userId, Pageable pageable);
}
