package com.expensetracker.core.service.notification;

import com.expensetracker.api.rest.ai.dto.InsightCard;
import com.expensetracker.api.rest.budget.dto.BudgetResponse;
import com.expensetracker.common.util.MoneyFormat;
import com.expensetracker.common.util.TimeSupport;
import com.expensetracker.core.service.ai.InsightService;
import com.expensetracker.core.service.budget.BudgetService;
import com.expensetracker.domain.entity.notification.NotificationEntity.Type;
import com.expensetracker.domain.repository.category.CategoryRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.TextStyle;
import java.util.Locale;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

/**
 * Creates notifications from rules when a transaction is saved: a budget reaching 80% / 100%,
 * an income entry, an unusually large expense, and one AI insight per day. Every notification
 * carries a dedupKey derived from the event, so re-running a rule never creates a second one.
 * Runs asynchronously and swallows its own failures, so it can never fail or slow the save.
 * Nothing here logs amounts, notes or other personal data.
 */
@Service
public class NotificationRuleService {

    private static final Logger logger = LoggerFactory.getLogger(NotificationRuleService.class);
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    private final NotificationService notificationService;
    private final BudgetService budgetService;
    private final InsightService insightService;
    private final CategoryRepository categoryRepository;
    private final BigDecimal largeAmountThreshold;

    public NotificationRuleService(NotificationService notificationService, BudgetService budgetService,
                                   InsightService insightService, CategoryRepository categoryRepository,
                                   @Value("${app.notifications.large-amount-threshold:10000}")
                                   BigDecimal largeAmountThreshold) {
        this.notificationService = notificationService;
        this.budgetService = budgetService;
        this.insightService = insightService;
        this.categoryRepository = categoryRepository;
        this.largeAmountThreshold = largeAmountThreshold;
    }

    @Async
    public void onTransactionSaved(UUID userId, UUID transactionId, UUID categoryId, String type,
                                   BigDecimal amount, LocalDate date) {
        try {
            if ("income".equals(type)) {
                notificationService.createOnce(userId, Type.PAYMENT, "Income received",
                        "+" + MoneyFormat.inr(amount) + " was added to your balance.",
                        "OPEN_TRANSACTION:" + transactionId, "income:" + transactionId);
            } else {
                if (amount.compareTo(largeAmountThreshold) >= 0) {
                    notificationService.createOnce(userId, Type.ALERT, "Large transaction",
                            "You spent " + MoneyFormat.inr(amount) + " in a single transaction.",
                            "OPEN_TRANSACTION:" + transactionId, "large:" + transactionId);
                }
                checkBudget(userId, categoryId, date);
            }
            dailyInsight(userId);
        } catch (RuntimeException e) {
            logger.warn("Notification rules failed ({})", e.getClass().getSimpleName());
        }
    }

    private void checkBudget(UUID userId, UUID categoryId, LocalDate date) {
        String categoryName = categoryRepository.findById(categoryId)
                .map(c -> c.getName()).orElse(null);
        if (categoryName == null) {
            return;
        }
        YearMonth month = YearMonth.from(date);
        BudgetResponse budget = budgetService.statusFor(userId, categoryName, month).orElse(null);
        if (budget == null) {
            return;
        }
        String monthName = month.getMonth().getDisplayName(TextStyle.FULL, Locale.ENGLISH);
        if (budget.percentUsed().compareTo(HUNDRED) >= 0) {
            notificationService.createOnce(userId, Type.ALERT, "Budget exceeded",
                    "You've gone over your " + budget.category() + " budget for " + monthName + ".",
                    "OPEN_BUDGET:" + budget.id(), "budget:" + budget.id() + ":" + month + ":100");
        } else if (budget.atRisk()) {
            notificationService.createOnce(userId, Type.ALERT, "Budget alert",
                    "You've used " + budget.percentUsed().setScale(0, java.math.RoundingMode.HALF_UP).toPlainString()
                            + "% of your " + budget.category() + " budget for " + monthName + ".",
                    "OPEN_BUDGET:" + budget.id(), "budget:" + budget.id() + ":" + month + ":80");
        }
    }

    private void dailyInsight(UUID userId) {
        if (notificationService.exists(userId, "ai:" + TimeSupport.today())) {
            return;
        }
        InsightCard card = insightService.cards(userId).stream()
                .filter(c -> !InsightService.EMPTY_KEY.equals(c.key()))
                .findFirst().orElse(null);
        if (card != null) {
            notificationService.createOnce(userId, Type.AI_INSIGHT, "Spending insight", card.text(),
                    "OPEN_INSIGHTS", "ai:" + TimeSupport.today());
        }
    }
}
