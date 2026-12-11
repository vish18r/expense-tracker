package com.expensetracker.core.service.budget;

import com.expensetracker.api.rest.budget.dto.BudgetRequest;
import com.expensetracker.api.rest.budget.dto.BudgetResponse;
import com.expensetracker.common.util.TimeSupport;
import com.expensetracker.domain.entity.budget.BudgetEntity;
import com.expensetracker.domain.repository.budget.BudgetRepository;
import com.expensetracker.domain.repository.transaction.TransactionRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

/** Budget CRUD plus month-by-month spent / remaining / percent-used, scoped to one user. */
@Service
public class BudgetService {

    public static final BigDecimal AT_RISK_PERCENT = BigDecimal.valueOf(80);

    private final BudgetRepository budgetRepository;
    private final TransactionRepository transactionRepository;

    public BudgetService(BudgetRepository budgetRepository, TransactionRepository transactionRepository) {
        this.budgetRepository = budgetRepository;
        this.transactionRepository = transactionRepository;
    }

    public BudgetResponse create(UUID userId, BudgetRequest request) {
        String category = request.category().trim();
        if (budgetRepository.findByUserIdAndCategoryIgnoreCase(userId, category).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A budget already exists for this category");
        }
        BudgetEntity budget = BudgetEntity.builder()
                .userId(userId).category(category).monthlyLimit(request.monthlyLimit()).build();
        try {
            budgetRepository.save(budget);
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A budget already exists for this category");
        }
        YearMonth month = currentMonth();
        return toResponse(budget, spentByCategory(userId, month), month);
    }

    public BudgetResponse update(UUID userId, UUID budgetId, BudgetRequest request) {
        BudgetEntity budget = findOwned(userId, budgetId);
        String category = request.category().trim();
        budgetRepository.findByUserIdAndCategoryIgnoreCase(userId, category)
                .filter(other -> !other.getId().equals(budgetId))
                .ifPresent(other -> {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "A budget already exists for this category");
                });
        budget.setCategory(category);
        budget.setMonthlyLimit(request.monthlyLimit());
        budget.setUpdatedAt(Instant.now());
        budgetRepository.save(budget);
        YearMonth month = currentMonth();
        return toResponse(budget, spentByCategory(userId, month), month);
    }

    public void delete(UUID userId, UUID budgetId) {
        budgetRepository.delete(findOwned(userId, budgetId));
    }

    /** All budgets with spending for the current (Asia/Kolkata) month. */
    public List<BudgetResponse> list(UUID userId) {
        return status(userId, currentMonth());
    }

    public List<BudgetResponse> status(UUID userId, String monthParam) {
        YearMonth month;
        try {
            month = monthParam == null || monthParam.isBlank() ? currentMonth() : YearMonth.parse(monthParam);
        } catch (DateTimeParseException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "month must be in YYYY-MM format");
        }
        return status(userId, month);
    }

    public List<BudgetResponse> status(UUID userId, YearMonth month) {
        List<BudgetEntity> budgets = budgetRepository.findByUserIdOrderByCategoryAsc(userId);
        if (budgets.isEmpty()) {
            return List.of();
        }
        Map<String, BigDecimal> spent = spentByCategory(userId, month);
        return budgets.stream().map(b -> toResponse(b, spent, month)).toList();
    }

    /** Status of the single budget for a category name in a month, if one is set. */
    public Optional<BudgetResponse> statusFor(UUID userId, String categoryName, YearMonth month) {
        return budgetRepository.findByUserIdAndCategoryIgnoreCase(userId, categoryName)
                .map(b -> toResponse(b, spentByCategory(userId, month), month));
    }

    private Map<String, BigDecimal> spentByCategory(UUID userId, YearMonth month) {
        Map<String, BigDecimal> spent = new HashMap<>();
        for (Object[] row : transactionRepository.sumExpenseByCategoryName(userId, month.atDay(1), month.atEndOfMonth())) {
            spent.put((String) row[0], (BigDecimal) row[1]);
        }
        return spent;
    }

    private BudgetResponse toResponse(BudgetEntity budget, Map<String, BigDecimal> spentByName, YearMonth month) {
        BigDecimal spent = spentByName.getOrDefault(budget.getCategory().toLowerCase(Locale.ROOT), BigDecimal.ZERO);
        BigDecimal limit = budget.getMonthlyLimit();
        BigDecimal percent = limit.signum() == 0 ? BigDecimal.ZERO
                : spent.multiply(BigDecimal.valueOf(100)).divide(limit, 2, RoundingMode.HALF_UP);
        return new BudgetResponse(budget.getId(), budget.getCategory(), limit.setScale(2, RoundingMode.HALF_UP),
                month.toString(), spent.setScale(2, RoundingMode.HALF_UP),
                limit.subtract(spent).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP),
                percent, percent.compareTo(AT_RISK_PERCENT) >= 0);
    }

    private BudgetEntity findOwned(UUID userId, UUID budgetId) {
        return budgetRepository.findByIdAndUserId(budgetId, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Budget not found"));
    }

    private static YearMonth currentMonth() {
        return YearMonth.from(TimeSupport.today());
    }
}
