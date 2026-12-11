package com.expensetracker.domain.repository.goal;

import com.expensetracker.domain.entity.goal.GoalEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface GoalRepository extends JpaRepository<GoalEntity, UUID> {

    List<GoalEntity> findByUserIdOrderByCreatedAtAsc(UUID userId);

    Optional<GoalEntity> findByIdAndUserId(UUID id, UUID userId);
}
