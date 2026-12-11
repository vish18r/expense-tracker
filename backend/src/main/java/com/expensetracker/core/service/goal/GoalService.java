package com.expensetracker.core.service.goal;

import com.expensetracker.api.rest.goal.dto.ContributeRequest;
import com.expensetracker.api.rest.goal.dto.GoalListResponse;
import com.expensetracker.api.rest.goal.dto.GoalRequest;
import com.expensetracker.api.rest.goal.dto.GoalResponse;
import com.expensetracker.domain.entity.goal.GoalEntity;
import com.expensetracker.domain.repository.goal.GoalRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** Savings goal CRUD plus contributions, scoped to one user. */
@Service
public class GoalService {

    private final GoalRepository goalRepository;

    public GoalService(GoalRepository goalRepository) {
        this.goalRepository = goalRepository;
    }

    public GoalListResponse list(UUID userId) {
        List<GoalEntity> goals = goalRepository.findByUserIdOrderByCreatedAtAsc(userId);
        BigDecimal totalSaved = goals.stream().map(GoalEntity::getSavedAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP);
        BigDecimal totalTarget = goals.stream().map(GoalEntity::getTargetAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP);
        int percent = totalTarget.signum() <= 0 ? 0
                : Math.min(100, totalSaved.multiply(BigDecimal.valueOf(100))
                        .divide(totalTarget, 0, RoundingMode.FLOOR).intValue());
        return new GoalListResponse(goals.stream().map(GoalService::toResponse).toList(),
                totalSaved, totalTarget, percent);
    }

    public GoalResponse create(UUID userId, GoalRequest request) {
        GoalEntity goal = GoalEntity.builder()
                .userId(userId)
                .name(request.name().trim())
                .icon(request.icon().trim())
                .targetAmount(request.targetAmount())
                .targetDate(request.targetDate())
                .build();
        return toResponse(goalRepository.save(goal));
    }

    public GoalResponse update(UUID userId, UUID goalId, GoalRequest request) {
        GoalEntity goal = findOwned(userId, goalId);
        goal.setName(request.name().trim());
        goal.setIcon(request.icon().trim());
        goal.setTargetAmount(request.targetAmount());
        goal.setTargetDate(request.targetDate());
        goal.setUpdatedAt(Instant.now());
        return toResponse(goalRepository.save(goal));
    }

    @Transactional
    public GoalResponse contribute(UUID userId, UUID goalId, ContributeRequest request) {
        if (goalRepository.addToSaved(goalId, userId, request.amount(), Instant.now()) == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Goal not found");
        }
        return toResponse(findOwned(userId, goalId));
    }

    public void delete(UUID userId, UUID goalId) {
        goalRepository.delete(findOwned(userId, goalId));
    }

    private GoalEntity findOwned(UUID userId, UUID goalId) {
        return goalRepository.findByIdAndUserId(goalId, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Goal not found"));
    }

    private static GoalResponse toResponse(GoalEntity g) {
        return new GoalResponse(g.getId(), g.getName(), g.getIcon(),
                g.getTargetAmount().setScale(2, RoundingMode.HALF_UP),
                g.getSavedAmount().setScale(2, RoundingMode.HALF_UP),
                g.getTargetDate(), g.getCreatedAt());
    }
}
