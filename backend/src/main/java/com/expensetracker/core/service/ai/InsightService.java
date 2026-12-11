package com.expensetracker.core.service.ai;

import com.expensetracker.api.rest.ai.dto.InsightCard;
import com.expensetracker.api.rest.budget.dto.BudgetResponse;
import com.expensetracker.common.util.MoneyFormat;
import com.expensetracker.common.util.TimeSupport;
import com.expensetracker.core.service.budget.BudgetService;
import com.expensetracker.domain.entity.category.CategoryEntity;
import com.expensetracker.domain.repository.category.CategoryRepository;
import com.expensetracker.domain.repository.transaction.TransactionRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

/**
 * Rule-based insight cards computed from the user's own transactions (no external AI service):
 * biggest expense category, week-over-week change, recurring payments, this month's savings and
 * budgets that are close to or over their limit.
 */
@Service
public class InsightService {

    public static final String EMPTY_KEY = "empty";
    private static final int MAX_CARDS = 5;

    private final TransactionRepository transactionRepository;
    private final CategoryRepository categoryRepository;
    private final BudgetService budgetService;

    public InsightService(TransactionRepository transactionRepository, CategoryRepository categoryRepository,
                          BudgetService budgetService) {
        this.transactionRepository = transactionRepository;
        this.categoryRepository = categoryRepository;
        this.budgetService = budgetService;
    }

    public List<InsightCard> cards(UUID userId) {
        LocalDate today = TimeSupport.today();
        YearMonth month = YearMonth.from(today);
        List<InsightCard> cards = new ArrayList<>();

        topCategoryCard(userId, month).ifPresent(cards::add);
        weekChangeCard(userId, today).ifPresent(cards::add);
        budgetCard(userId, month).ifPresent(cards::add);
        recurringCard(userId, today).ifPresent(cards::add);
        savingsCard(userId, month).ifPresent(cards::add);

        if (cards.isEmpty()) {
            cards.add(new InsightCard(EMPTY_KEY, "EMPTY",
                    "Add a few transactions and I'll start spotting patterns in your spending.", null));
        }
        return cards.stream().limit(MAX_CARDS).toList();
    }

    private java.util.Optional<InsightCard> topCategoryCard(UUID userId, YearMonth month) {
        List<Object[]> rows = transactionRepository.sumByCategoryForType(userId, "expense",
                month.atDay(1), month.atEndOfMonth());
        return rows.stream()
                .max(Comparator.comparing(r -> (BigDecimal) r[1]))
                .flatMap(r -> categoryRepository.findById((UUID) r[0]).map(CategoryEntity::getName))
                .map(name -> new InsightCard("top-category", "TOP_CATEGORY",
                        name + " is your biggest expense this month.", null));
    }

    private java.util.Optional<InsightCard> weekChangeCard(UUID userId, LocalDate today) {
        BigDecimal thisWeek = nz(transactionRepository.sumAmount(userId, "expense", today.minusDays(6), today));
        BigDecimal lastWeek = nz(transactionRepository.sumAmount(userId, "expense",
                today.minusDays(13), today.minusDays(7)));
        if (lastWeek.signum() == 0) {
            return java.util.Optional.empty();
        }
        BigDecimal pct = thisWeek.subtract(lastWeek).abs().multiply(BigDecimal.valueOf(100))
                .divide(lastWeek, 0, RoundingMode.HALF_UP);
        int cmp = thisWeek.compareTo(lastWeek);
        if (cmp == 0 || pct.signum() == 0) {
            return java.util.Optional.of(new InsightCard("week-change", "WEEK_CHANGE",
                    "You spent about the same as last week.", null));
        }
        return java.util.Optional.of(new InsightCard("week-change", "WEEK_CHANGE",
                "You spent " + pct.toPlainString() + "% " + (cmp < 0 ? "less" : "more") + " than last week.", null));
    }

    private java.util.Optional<InsightCard> budgetCard(UUID userId, YearMonth month) {
        return budgetService.status(userId, month).stream()
                .filter(BudgetResponse::atRisk)
                .max(Comparator.comparing(BudgetResponse::percentUsed))
                .map(b -> {
                    boolean over = b.percentUsed().compareTo(BigDecimal.valueOf(100)) >= 0;
                    String text = over
                            ? "You've gone over your " + b.category() + " budget this month."
                            : "Your " + b.category() + " budget is " + b.percentUsed().setScale(0, RoundingMode.HALF_UP)
                                    .toPlainString() + "% used.";
                    return new InsightCard("budget-" + b.id(), "BUDGET", text, null);
                });
    }

    private java.util.Optional<InsightCard> recurringCard(UUID userId, LocalDate today) {
        List<Object[]> rows = transactionRepository.findRecurringExpenses(userId, today.minusMonths(6), 3,
                PageRequest.of(0, 1));
        return rows.stream().findFirst().map(r -> {
            String note = Objects.toString(r[0], "");
            String shown = note.length() > 40 ? note.substring(0, 40) : note;
            if (!shown.isEmpty()) {
                shown = shown.substring(0, 1).toUpperCase(Locale.ROOT) + shown.substring(1);
            }
            return new InsightCard("recurring", "RECURRING",
                    "You could save more by reviewing a recurring payment that appears every month.",
                    shown + " \u00b7 " + MoneyFormat.inr((BigDecimal) r[1]));
        });
    }

    private java.util.Optional<InsightCard> savingsCard(UUID userId, YearMonth month) {
        BigDecimal income = nz(transactionRepository.sumAmount(userId, "income", month.atDay(1), month.atEndOfMonth()));
        BigDecimal expense = nz(transactionRepository.sumAmount(userId, "expense", month.atDay(1), month.atEndOfMonth()));
        BigDecimal net = income.subtract(expense);
        if (income.signum() > 0 && net.signum() > 0) {
            return java.util.Optional.of(new InsightCard("savings", "SAVINGS",
                    "You've saved " + MoneyFormat.inr(net) + " so far this month.", null));
        }
        if (expense.signum() > 0 && net.signum() < 0) {
            return java.util.Optional.of(new InsightCard("savings", "SAVINGS",
                    "You've spent " + MoneyFormat.inr(net.abs()) + " more than you earned this month.", null));
        }
        return java.util.Optional.empty();
    }

    private static BigDecimal nz(BigDecimal v) {
        return v == null ? BigDecimal.ZERO : v;
    }
}
