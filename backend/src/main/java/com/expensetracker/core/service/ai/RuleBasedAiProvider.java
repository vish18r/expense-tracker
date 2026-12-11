package com.expensetracker.core.service.ai;

import com.expensetracker.api.rest.ai.dto.InsightCard;
import com.expensetracker.common.util.MoneyFormat;
import com.expensetracker.common.util.TimeSupport;
import com.expensetracker.domain.entity.category.CategoryEntity;
import com.expensetracker.domain.repository.category.CategoryRepository;
import com.expensetracker.domain.repository.transaction.TransactionRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/** Keyword/intent rules over the user's own transactions; no external service, no message logging. */
@Component
public class RuleBasedAiProvider implements AiProvider {

    private static final Pattern ON_WORDS = Pattern.compile("\\bon\\s+([a-z][a-z &/-]*?)\\s*(?:this|last|today|\\?|\\.|!|$)");

    private final TransactionRepository transactionRepository;
    private final CategoryRepository categoryRepository;
    private final InsightService insightService;

    public RuleBasedAiProvider(TransactionRepository transactionRepository, CategoryRepository categoryRepository,
                               InsightService insightService) {
        this.transactionRepository = transactionRepository;
        this.categoryRepository = categoryRepository;
        this.insightService = insightService;
    }

    @Override
    public String reply(UUID userId, String message) {
        String m = message.toLowerCase(Locale.ROOT).trim();
        if (m.contains("budget") && (m.contains("create") || m.contains("set") || m.contains("make"))) {
            return budgetAdvice(userId);
        }
        if (m.contains("how much") && (m.contains("spend") || m.contains("spent"))) {
            return spentOnCategory(userId, m);
        }
        if (m.contains("save more") || m.contains("how can i save") || m.contains("tips")) {
            return saveMore(userId);
        }
        if ((m.contains("where") && (m.contains("money") || m.contains("spend") || m.contains("went")))
                || m.contains("analyze") || m.contains("analyse")) {
            return whereDidMoneyGo(userId);
        }
        if (m.contains("how am i doing") || m.contains("doing this month") || m.contains("savings")
                || m.contains("how's my month") || m.contains("hows my month")) {
            return howAmIDoing(userId);
        }
        if (m.contains("help") || m.contains("what can you do")) {
            return help();
        }
        return "I didn't quite get that. " + help();
    }

    private String whereDidMoneyGo(UUID userId) {
        YearMonth month = YearMonth.from(TimeSupport.today());
        List<Object[]> rows = transactionRepository.sumByCategoryForType(userId, "expense",
                month.atDay(1), month.atEndOfMonth());
        if (rows.isEmpty()) {
            return "You haven't logged any expenses this month yet.";
        }
        BigDecimal total = rows.stream().map(r -> (BigDecimal) r[1]).reduce(BigDecimal.ZERO, BigDecimal::add);
        Map<UUID, String> names = categoryRepository.findAllById(rows.stream().map(r -> (UUID) r[0]).toList())
                .stream().collect(Collectors.toMap(CategoryEntity::getId, CategoryEntity::getName, (a, b) -> a));
        String top = rows.stream()
                .sorted(Comparator.comparing((Object[] r) -> (BigDecimal) r[1]).reversed())
                .limit(3)
                .map(r -> names.getOrDefault((UUID) r[0], "Uncategorized") + " " + MoneyFormat.inr((BigDecimal) r[1])
                        + " (" + pct((BigDecimal) r[1], total) + "%)")
                .collect(Collectors.joining(", "));
        return "This month you've spent " + MoneyFormat.inr(total) + ". Top categories: " + top + ".";
    }

    private String spentOnCategory(UUID userId, String m) {
        LocalDate today = TimeSupport.today();
        LocalDate from = YearMonth.from(today).atDay(1);
        LocalDate to = YearMonth.from(today).atEndOfMonth();
        String scope = "this month";
        if (m.contains("last month")) {
            YearMonth last = YearMonth.from(today).minusMonths(1);
            from = last.atDay(1);
            to = last.atEndOfMonth();
            scope = "last month";
        } else if (m.contains("this week") || m.contains("last 7 days")) {
            from = today.minusDays(6);
            to = today;
            scope = "in the last 7 days";
        } else if (m.contains("today")) {
            from = today;
            to = today;
            scope = "today";
        }

        List<String> userCategories = categoryRepository.findByUserIdAndDeletedFalse(userId).stream()
                .map(CategoryEntity::getName).distinct().toList();
        String matched = userCategories.stream()
                .filter(n -> m.contains(n.toLowerCase(Locale.ROOT)))
                .max(Comparator.comparingInt(String::length))
                .orElse(null);
        if (matched == null) {
            Matcher on = ON_WORDS.matcher(m);
            String guess = on.find() ? on.group(1).trim() : null;
            return (guess == null ? "Which category do you mean? " : "I couldn't find a category called \"" + guess + "\". ")
                    + (userCategories.isEmpty() ? "You don't have any categories yet."
                    : "Your categories: " + String.join(", ", userCategories.stream().limit(8).toList()) + ".");
        }

        Map<String, BigDecimal> byName = new HashMap<>();
        for (Object[] row : transactionRepository.sumExpenseByCategoryName(userId, from, to)) {
            byName.put((String) row[0], (BigDecimal) row[1]);
        }
        BigDecimal spent = byName.getOrDefault(matched.toLowerCase(Locale.ROOT), BigDecimal.ZERO);
        return "You spent " + MoneyFormat.inr(spent) + " on " + matched + " " + scope + ".";
    }

    private String howAmIDoing(UUID userId) {
        YearMonth month = YearMonth.from(TimeSupport.today());
        BigDecimal income = nz(transactionRepository.sumAmount(userId, "income", month.atDay(1), month.atEndOfMonth()));
        BigDecimal expense = nz(transactionRepository.sumAmount(userId, "expense", month.atDay(1), month.atEndOfMonth()));
        if (income.signum() == 0 && expense.signum() == 0) {
            return "No income or expenses logged this month yet.";
        }
        BigDecimal net = income.subtract(expense);
        String base = "This month you've earned " + MoneyFormat.inr(income) + " and spent " + MoneyFormat.inr(expense) + ", ";
        if (net.signum() >= 0) {
            String rate = income.signum() == 0 ? "" : " (" + pct(net, income) + "% of your income)";
            return base + "so you've saved " + MoneyFormat.inr(net) + rate + ".";
        }
        return base + "so you're " + MoneyFormat.inr(net.abs()) + " over what you earned.";
    }

    private String saveMore(UUID userId) {
        List<InsightCard> cards = insightService.cards(userId);
        String tips = cards.stream()
                .filter(c -> !InsightService.EMPTY_KEY.equals(c.key()))
                .map(InsightCard::text).limit(3).collect(Collectors.joining(" "));
        return tips.isEmpty() ? "Log a few more transactions and I'll suggest where you can save." : tips;
    }

    private String budgetAdvice(UUID userId) {
        YearMonth month = YearMonth.from(TimeSupport.today());
        List<Object[]> rows = transactionRepository.sumByCategoryForType(userId, "expense",
                month.atDay(1), month.atEndOfMonth());
        var top = rows.stream().max(Comparator.comparing(r -> (BigDecimal) r[1]));
        if (top.isEmpty()) {
            return "You can set a monthly limit for any category under Budgets. Log some expenses first and I'll suggest one.";
        }
        String name = categoryRepository.findById((UUID) top.get()[0]).map(CategoryEntity::getName).orElse("your top category");
        BigDecimal suggested = ((BigDecimal) top.get()[1]).multiply(new BigDecimal("0.9"))
                .setScale(0, RoundingMode.HALF_UP);
        return "Your biggest category this month is " + name + ". A monthly limit of about "
                + MoneyFormat.inr(suggested) + " would keep it in check. You can set it under Budgets.";
    }

    private static String help() {
        return "I can tell you where your money went this month, how much you spent on a category "
                + "(try \"How much did I spend on Food?\"), how you're doing this month, and tips to save more.";
    }

    private static BigDecimal pct(BigDecimal part, BigDecimal whole) {
        return whole.signum() == 0 ? BigDecimal.ZERO
                : part.multiply(BigDecimal.valueOf(100)).divide(whole, 0, RoundingMode.HALF_UP);
    }

    private static BigDecimal nz(BigDecimal v) {
        return v == null ? BigDecimal.ZERO : v;
    }
}
