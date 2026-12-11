package com.expensetracker.domain.repository.goal;

import com.expensetracker.domain.entity.goal.GoalEntity;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface GoalRepository extends JpaRepository<GoalEntity, UUID> {

    List<GoalEntity> findByUserIdOrderByCreatedAtAsc(UUID userId);

    Optional<GoalEntity> findByIdAndUserId(UUID id, UUID userId);

    /** Atomically adds to the saved amount so two simultaneous contributions can never overwrite each other. */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE GoalEntity g SET g.savedAmount = g.savedAmount + :amt, g.updatedAt = :now "
            + "WHERE g.id = :id AND g.userId = :userId")
    int addToSaved(@Param("id") UUID id, @Param("userId") UUID userId, @Param("amt") BigDecimal amt,
                   @Param("now") Instant now);
}
