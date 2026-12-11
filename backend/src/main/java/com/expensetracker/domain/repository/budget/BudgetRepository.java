package com.expensetracker.domain.repository.budget;

import com.expensetracker.domain.entity.budget.BudgetEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BudgetRepository extends JpaRepository<BudgetEntity, UUID> {

    List<BudgetEntity> findByUserIdOrderByCategoryAsc(UUID userId);

    Optional<BudgetEntity> findByIdAndUserId(UUID id, UUID userId);

    Optional<BudgetEntity> findByUserIdAndCategoryIgnoreCase(UUID userId, String category);
}
