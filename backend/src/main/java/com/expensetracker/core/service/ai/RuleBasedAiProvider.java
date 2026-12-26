package com.expensetracker.core.service.ai;

import com.expensetracker.api.rest.ai.dto.AiCard;
import com.expensetracker.api.rest.ai.dto.ReplyType;
import com.expensetracker.api.rest.budget.dto.BudgetResponse;
import com.expensetracker.common.util.MoneyFormat;
import com.expensetracker.common.util.TimeSupport;
import com.expensetracker.core.service.budget.BudgetService;
import com.expensetracker.core.service.profile.ProfileService;
import com.expensetracker.domain.entity.category.CategoryEntity;
import com.expensetracker.domain.entity.transaction.TransactionEntity;
import com.expensetracker.domain.repository.category.CategoryRepository;
import com.expensetracker.domain.repository.transaction.TransactionRepository;
import com.expensetracker.domain.repository.user.UserRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Component;

/**
 * Answers questions from the user's own transactions with plain rules. Every query is scoped to the user id;
 * nothing the user asked, no amount, no payee and no answer is ever logged.
 */
@Component
public class RuleBasedAiProvider implements AiProvider {
    /** The assistant's name shown to users. */
    static final String AI_NAME = "Ayra";


    public static final String Q_SPENT = "How much did I spend this month?";
    public static final String Q_LEFT = "How much is left this month?";
    public static final String Q_WHERE = "Where did my money go?";
    public static final String Q_COMPARE = "Compare this month with last month";
    public static final String Q_BUDGET = "Am I over budget?";
    public static final String Q_SAVE = "Did I save money this month?";
    public static final String Q_TIPS = "How can I save more?";
    public static final String Q_BIGGEST = "What was my biggest expense this month?";
    public static final String Q_INCOME = "How much did I earn this month?";
    public static final String Q_SUBS = "What subscriptions do I pay?";
    public static final String Q_AFFORD = "Can I afford a purchase?";
    public static final String Q_HELP = "What can you do?";

    static final String UNKNOWN_TEXT = "I can answer questions about your spending, income, budgets, and savings. "
            + "Try: How much did I spend this month?";
    static final String HELP_TEXT = "I can answer questions about your spending, income, budgets, and savings. For "
            + "example: how much you spent or earned this month or last month, where your money went, what is left "
            + "this month, how this month compares with last month, whether you are over budget, what subscriptions "
            + "you pay, or whether you can afford a purchase.";
    static final String CLARIFY_TEXT = "I'm not sure what you're asking. Did you mean one of these?";
    private static final String NOT_ADVICE = " This is a calculation from your own numbers, not financial advice.";

    private static final Map<AiIntent, String> CLARIFY_CHIP = Map.ofEntries(
            Map.entry(AiIntent.REMAINING_BALANCE, "Remaining balance this month"),
            Map.entry(AiIntent.TOTAL_SPENT, "Total spent this month"),
            Map.entry(AiIntent.TOTAL_INCOME, "Total income this month"),
            Map.entry(AiIntent.SAVINGS, Q_SAVE),
            Map.entry(AiIntent.TOP_CATEGORIES, Q_WHERE),
            Map.entry(AiIntent.LARGEST_TRANSACTION, Q_BIGGEST),
            Map.entry(AiIntent.COMPARE_PERIODS, Q_COMPARE),
            Map.entry(AiIntent.BUDGET_STATUS, Q_BUDGET),
            Map.entry(AiIntent.CAN_AFFORD, Q_AFFORD),
            Map.entry(AiIntent.RECURRING, Q_SUBS),
            Map.entry(AiIntent.SAVING_TIPS, Q_TIPS),
            Map.entry(AiIntent.CATEGORY_SPENT, Q_WHERE),
            Map.entry(AiIntent.PAYEE_SEARCH, Q_SPENT));

    private static final Map<AiIntent, List<String>> FOLLOW_UPS = Map.ofEntries(
            Map.entry(AiIntent.TOTAL_SPENT, List.of(Q_WHERE, Q_COMPARE, Q_LEFT)),
            Map.entry(AiIntent.TOTAL_INCOME, List.of(Q_SAVE, Q_LEFT, Q_SPENT)),
            Map.entry(AiIntent.CATEGORY_SPENT, List.of(Q_WHERE, Q_COMPARE, Q_TIPS)),
            Map.entry(AiIntent.TOP_CATEGORIES, List.of(Q_BIGGEST, Q_COMPARE, Q_TIPS)),
            Map.entry(AiIntent.LARGEST_TRANSACTION, List.of(Q_WHERE, Q_SPENT)),
            Map.entry(AiIntent.SAVINGS, List.of(Q_TIPS, Q_COMPARE, Q_BUDGET)),
            Map.entry(AiIntent.REMAINING_BALANCE, List.of(Q_SPENT, Q_INCOME, Q_AFFORD)),
            Map.entry(AiIntent.COMPARE_PERIODS, List.of(Q_WHERE, Q_TIPS)),
            Map.entry(AiIntent.PAYEE_SEARCH, List.of(Q_SPENT, Q_WHERE, Q_SUBS)),
            Map.entry(AiIntent.BUDGET_STATUS, List.of(Q_WHERE, Q_TIPS, Q_LEFT)),
            Map.entry(AiIntent.CAN_AFFORD, List.of(Q_LEFT, Q_BUDGET, Q_TIPS)),
            Map.entry(AiIntent.RECURRING, List.of(Q_SPENT, Q_TIPS)),
            Map.entry(AiIntent.SAVING_TIPS, List.of(Q_WHERE, Q_BUDGET, Q_COMPARE)));

    private static final List<String> STARTERS = List.of(Q_SPENT, Q_LEFT, Q_WHERE);

    private final TransactionRepository transactions;
    private final CategoryRepository categories;
    private final BudgetService budgetService;
    private final UserRepository userRepository;
    private final ProfileService profileService;
    private final AiQuestionParser parser;
    private final AiConversationContext context;

    public RuleBasedAiProvider(TransactionRepository transactions, CategoryRepository categories,
                               BudgetService budgetService, UserRepository userRepository,
                               ProfileService profileService, AiQuestionParser parser,
                               AiConversationContext context) {
        this.transactions = transactions;
        this.categories = categories;
        this.budgetService = budgetService;
        this.userRepository = userRepository;
        this.profileService = profileService;
        this.parser = parser;
        this.context = context;
    }

    @Override
    public AiReply respond(UUID userId, String message) {
        LocalDate today = TimeSupport.today();
        List<CategoryEntity> userCategories = categories.findByUserIdAndDeletedFalse(userId);
        AiQuestionParser.Inputs inputs = new AiQuestionParser.Inputs(
                userCategories.stream().map(c -> new AiQuestionParser.UserCategory(c.getName(), c.getType())).toList(),
                transactions.findRecentPayeeNotes(userId, PageRequest.of(0, 300)));
        AiConversationContext.State prior = context.get(userId).orElse(null);
        AiQuestionParser.Parsed parsed = parser.parse(message, inputs, today, prior);

        return switch (parsed.replyType()) {
            case SMALL_TALK -> smallTalk(userId, parsed.intent(), message);
            case HELP -> AiReply.of(ReplyType.HELP, parsed.intent() == AiIntent.HELP ? HELP_TEXT : UNKNOWN_TEXT,
                    STARTERS, parsed.intent());
            case CLARIFY -> clarify(parsed);
            case ANSWER -> answered(userId, parsed, today, userCategories);
        };
    }

    // ---- small talk, clarify -----------------------------------------------------------------------------

    private AiReply smallTalk(UUID userId, AiIntent intent, String message) {
        String name = profileName(userId);
        String text = switch (intent) {
            case GREETING -> greeting(message, name) + " I'm " + AI_NAME + ", your money assistant. Ask me about your spending, "
                    + "income, budgets or savings.";
            case INTRODUCTION -> name == null
                    ? "Nice to meet you! I'm " + AI_NAME + ", your money assistant. Ask me about your spending, income, "
                    + "budgets or savings."
                    : "Nice to meet you, " + name + "! I'm " + AI_NAME + ", your money assistant. Ask me about your "
                    + "spending, income, budgets or savings.";
            case THANKS -> "You're welcome! Anything else you'd like to know about your money?";
            case GOODBYE -> "Goodbye! Come back any time you want to check your spending.";
            default -> "I'm doing well, thanks for asking! I'm " + AI_NAME + ", your money assistant: I can answer "
                    + "questions about your own spending, income, budgets and savings.";
        };
        List<String> chips = intent == AiIntent.GOODBYE ? List.of() : STARTERS;
        return AiReply.of(ReplyType.SMALL_TALK, text, chips, intent);
    }

    /** Answers in the user's own words: "good morning" gets "Good morning, Vishal!", "hi" gets "Hi Vishal!". */
    static String greeting(String message, String name) {
        String m = message == null ? "" : message.toLowerCase(Locale.ROOT);
        boolean named = name != null && !name.isBlank();
        if (m.contains("good morning") || m.matches(".*\\bgm\\b.*")) return named ? "Good morning, " + name + "!" : "Good morning!";
        if (m.contains("good afternoon")) return named ? "Good afternoon, " + name + "!" : "Good afternoon!";
        if (m.contains("good evening")) return named ? "Good evening, " + name + "!" : "Good evening!";
        if (m.contains("namaste")) return named ? "Namaste, " + name + "!" : "Namaste!";
        String opener = m.contains("hello") ? "Hello" : m.contains("hey") ? "Hey" : "Hi";
        return opener + " " + (named ? name : "there") + "!";
    }

    /** The name from the user's profile (same source as GET /api/me/profile), never the name typed in chat. */
    private String profileName(UUID userId) {
        return userRepository.findById(userId).map(u -> {
            var profile = profileService.profile(u);
            String first = profile.firstName();
            return first != null && !first.isBlank() ? first : profile.name();
        }).filter(n -> n != null && !n.isBlank()).orElse(null);
    }

    private AiReply clarify(AiQuestionParser.Parsed parsed) {
        List<String> chips = new ArrayList<>();
        for (AiQuestionParser.Candidate c : parsed.candidates()) {
            String chip = CLARIFY_CHIP.get(c.intent());
            if (chip != null && !chips.contains(chip)) {
                chips.add(chip);
            }
        }
        if (chips.size() < 3) {
            chips.add("Help");
        }
        return AiReply.of(ReplyType.CLARIFY, CLARIFY_TEXT, chips.size() > 3 ? chips.subList(0, 3) : chips,
                AiIntent.UNKNOWN);
    }

    // ---- answers -----------------------------------------------------------------------------------------

    private AiReply answered(UUID userId, AiQuestionParser.Parsed p, LocalDate today,
                             List<CategoryEntity> userCategories) {
        AiPeriod monthly = monthOf(today);
        AiPeriod period = p.periods().isEmpty() ? null : p.periods().get(0);
        AiReply reply = switch (p.intent()) {
            case TOTAL_SPENT -> total(userId, "expense", period == null ? AiPeriod.everything() : period, p.intent());
            case TOTAL_INCOME -> total(userId, "income", period == null ? AiPeriod.everything() : period, p.intent());
            case REMAINING_BALANCE -> remaining(userId, period == null ? monthly : period);
            case SAVINGS -> savings(userId, period == null ? monthly : period);
            case CATEGORY_SPENT -> categorySpent(userId, p, period == null ? AiPeriod.everything() : period,
                    userCategories);
            case TOP_CATEGORIES -> topCategories(userId, period == null ? monthly : period);
            case LARGEST_TRANSACTION -> largest(userId, period == null ? AiPeriod.everything() : period);
            case COMPARE_PERIODS -> compare(userId, p, today);
            case PAYEE_SEARCH -> payee(userId, p, period == null ? AiPeriod.everything() : period);
            case BUDGET_STATUS -> budgets(userId, p, period == null ? monthly : period, today);
            case CAN_AFFORD -> canAfford(userId, p, monthly);
            case RECURRING -> recurring(userId, today);
            case SAVING_TIPS -> tips(userId, monthly, today);
            default -> AiReply.of(ReplyType.HELP, UNKNOWN_TEXT, STARTERS, AiIntent.UNKNOWN);
        };
        if (reply.type() == ReplyType.ANSWER && reply.period() != null) {
            context.remember(userId, new AiConversationContext.State(p.intent(), reply.period(), p.category()));
        }
        return reply;
    }

    private AiReply total(UUID userId, String type, AiPeriod period, AiIntent intent) {
        BigDecimal sum = nz(transactions.sumAmount(userId, type, period.from(), period.to()));
        String verb = "expense".equals(type) ? "spent" : "earned";
        String none = "expense".equals(type) ? "any expenses" : "any income";
        String text = sum.signum() == 0
                ? "You haven't logged " + none + " " + phrase(period) + "."
                : "You " + verb + " " + MoneyFormat.inr(sum) + " " + phrase(period) + ".";
        return answer(intent, text, period, List.of());
    }

    private AiReply remaining(UUID userId, AiPeriod period) {
        BigDecimal income = nz(transactions.sumAmount(userId, "income", period.from(), period.to()));
        BigDecimal expense = nz(transactions.sumAmount(userId, "expense", period.from(), period.to()));
        BigDecimal balance = income.subtract(expense);
        String text = period.allTime()
                ? "Your overall balance is " + MoneyFormat.inr(balance) + "."
                : "Your balance " + phrase(period) + " is " + MoneyFormat.inr(balance) + ".";
        AiCard card = new AiCard("summary", "Balance", List.of(
                row("name", "Income", "amount", income), row("name", "Spent", "amount", expense),
                row("name", "Balance", "amount", balance)));
        return answer(AiIntent.REMAINING_BALANCE, text, period, List.of(card));
    }

    private AiReply savings(UUID userId, AiPeriod period) {
        BigDecimal income = nz(transactions.sumAmount(userId, "income", period.from(), period.to()));
        BigDecimal expense = nz(transactions.sumAmount(userId, "expense", period.from(), period.to()));
        if (income.signum() == 0 && expense.signum() == 0) {
            return answer(AiIntent.SAVINGS, "You haven't logged any income or expenses " + phrase(period) + " yet.",
                    period, List.of());
        }
        BigDecimal net = income.subtract(expense);
        String text;
        if (net.signum() >= 0) {
            String rate = income.signum() == 0 ? "" : " (" + pct(net, income) + "% of your income)";
            text = "You saved " + MoneyFormat.inr(net) + " " + phrase(period) + rate + ". You earned "
                    + MoneyFormat.inr(income) + " and spent " + MoneyFormat.inr(expense) + ".";
        } else {
            text = "You didn't save " + phrase(period) + ": you spent " + MoneyFormat.inr(net.abs())
                    + " more than you earned (earned " + MoneyFormat.inr(income) + ", spent "
                    + MoneyFormat.inr(expense) + ").";
        }
        AiCard card = new AiCard("summary", "Savings", List.of(
                row("name", "Income", "amount", income), row("name", "Spent", "amount", expense),
                row("name", "Saved", "amount", net)));
        return answer(AiIntent.SAVINGS, text, period, List.of(card));
    }

    private AiReply categorySpent(UUID userId, AiQuestionParser.Parsed p, AiPeriod period,
                                  List<CategoryEntity> userCategories) {
        if (p.category() == null) {
            String topic = p.unknownTopic() == null ? "that" : "\"" + p.unknownTopic() + "\"";
            String names = userCategories.stream().map(CategoryEntity::getName).distinct().limit(8)
                    .collect(Collectors.joining(", "));
            String text = "I couldn't find a category called " + topic + ". "
                    + (names.isEmpty() ? "You don't have any categories yet." : "Your categories: " + names + ".");
            return new AiReply(ReplyType.ANSWER, text, List.of(), List.of(Q_WHERE, Q_SPENT),
                    AiIntent.CATEGORY_SPENT, null);
        }
        boolean income = "income".equalsIgnoreCase(p.categoryType());
        String type = income ? "income" : "expense";
        BigDecimal sum = BigDecimal.ZERO;
        Map<UUID, String> names = new HashMap<>();
        List<Object[]> rows = transactions.sumByCategoryForType(userId, type, period.from(), period.to());
        names.putAll(categoryNames(rows.stream().map(r -> (UUID) r[0]).toList()));
        for (Object[] row : rows) {
            String name = names.get((UUID) row[0]);
            if (name != null && name.equalsIgnoreCase(p.category())) {
                sum = sum.add((BigDecimal) row[1]);
            }
        }
        BigDecimal all = nz(transactions.sumAmount(userId, type, period.from(), period.to()));
        String text;
        if (sum.signum() == 0) {
            text = "You haven't " + (income ? "earned anything from " : "spent anything on ") + p.category() + " "
                    + phrase(period) + ".";
        } else {
            String share = all.signum() == 0 ? "" : ", which is " + pct(sum, all) + "% of your "
                    + (income ? "income" : "spending");
            text = "You " + (income ? "earned " : "spent ") + MoneyFormat.inr(sum) + (income ? " from " : " on ")
                    + p.category() + " " + phrase(period) + share + ".";
        }
        return answer(AiIntent.CATEGORY_SPENT, text, period, List.of());
    }

    private AiReply topCategories(UUID userId, AiPeriod period) {
        List<Object[]> rows = transactions.sumByCategoryForType(userId, "expense", period.from(), period.to());
        if (rows.isEmpty()) {
            return answer(AiIntent.TOP_CATEGORIES, "You haven't logged any expenses " + phrase(period) + " yet.",
                    period, List.of());
        }
        BigDecimal total = rows.stream().map(r -> (BigDecimal) r[1]).reduce(BigDecimal.ZERO, BigDecimal::add);
        Map<UUID, String> names = categoryNames(rows.stream().map(r -> (UUID) r[0]).toList());
        List<Object[]> sorted = rows.stream()
                .sorted(Comparator.comparing((Object[] r) -> (BigDecimal) r[1]).reversed()).limit(5).toList();
        List<Map<String, Object>> cardRows = new ArrayList<>();
        List<String> parts = new ArrayList<>();
        for (Object[] r : sorted) {
            String name = names.getOrDefault((UUID) r[0], "Uncategorized");
            BigDecimal amount = (BigDecimal) r[1];
            cardRows.add(row("name", name, "amount", amount, "percent", pct(amount, total)));
            parts.add(name + " " + MoneyFormat.inr(amount) + " (" + pct(amount, total) + "%)");
        }
        String text = "You spent " + MoneyFormat.inr(total) + " " + phrase(period) + ". Top categories: "
                + String.join(", ", parts) + ".";
        return answer(AiIntent.TOP_CATEGORIES, text, period,
                List.of(new AiCard("categories", "Top categories", cardRows)));
    }

    private AiReply largest(UUID userId, AiPeriod period) {
        List<TransactionEntity> top = transactions.findLargest(userId, "expense", period.from(), period.to(),
                PageRequest.of(0, 1));
        if (top.isEmpty()) {
            return answer(AiIntent.LARGEST_TRANSACTION, "You haven't logged any expenses " + phrase(period) + ".",
                    period, List.of());
        }
        TransactionEntity t = top.get(0);
        String category = categories.findById(t.getCategoryId()).map(CategoryEntity::getName)
                .orElse("an uncategorised expense");
        String note = t.getNote() == null || t.getNote().isBlank() ? "" : " (" + t.getNote().trim() + ")";
        String text = "Your biggest expense " + phrase(period) + " was " + MoneyFormat.inr(t.getAmount()) + " on "
                + category + note + ", on " + t.getTransactionDate() + ".";
        return answer(AiIntent.LARGEST_TRANSACTION, text, period, List.of());
    }

    private AiReply compare(UUID userId, AiQuestionParser.Parsed p, LocalDate today) {
        AiPeriod current;
        AiPeriod previous;
        if (p.periods().size() >= 2) {
            AiPeriod a = p.periods().get(0);
            AiPeriod b = p.periods().get(1);
            boolean aLater = a.from().isAfter(b.from());
            current = aLater ? a : b;
            previous = aLater ? b : a;
        } else {
            current = p.periods().isEmpty() ? monthOf(today) : p.periods().get(0);
            previous = AiPeriodParser.previousOf(current, today);
        }
        BigDecimal curTotal = nz(transactions.sumAmount(userId, "expense", current.from(), current.to()));
        BigDecimal prevTotal = nz(transactions.sumAmount(userId, "expense", previous.from(), previous.to()));
        Map<String, BigDecimal> cur = byName(userId, current);
        Map<String, BigDecimal> prev = byName(userId, previous);
        Set<String> keys = new TreeSet<>(cur.keySet());
        keys.addAll(prev.keySet());
        List<Map<String, Object>> rows = keys.stream().map(k -> {
            BigDecimal c = cur.getOrDefault(k, BigDecimal.ZERO);
            BigDecimal pr = prev.getOrDefault(k, BigDecimal.ZERO);
            BigDecimal change = c.subtract(pr);
            Object changePercent = pr.signum() == 0 ? null
                    : change.multiply(BigDecimal.valueOf(100)).divide(pr, 0, RoundingMode.HALF_UP);
            return row("name", titleCase(k), "current", c, "previous", pr, "change", change,
                    "changePercent", changePercent);
        }).sorted(Comparator.comparing((Map<String, Object> r) -> ((BigDecimal) r.get("change")).abs()).reversed())
                .limit(6).toList();
        String curLabel = phraseLabel(current);
        String prevLabel = phraseLabel(previous);
        String text;
        if (curTotal.signum() == 0 && prevTotal.signum() == 0) {
            text = "You haven't logged any expenses in either period.";
        } else if (prevTotal.signum() == 0) {
            text = "You spent " + MoneyFormat.inr(curTotal) + " " + curLabel + " and nothing " + prevLabel + ".";
        } else {
            BigDecimal change = curTotal.subtract(prevTotal);
            String direction = change.signum() >= 0 ? "up " : "down ";
            text = "You spent " + MoneyFormat.inr(curTotal) + " " + curLabel + " compared with "
                    + MoneyFormat.inr(prevTotal) + " " + prevLabel + ": " + direction + MoneyFormat.inr(change.abs())
                    + " (" + pct(change.abs(), prevTotal) + "%).";
        }
        AiPeriod shown = new AiPeriod(current.label() + " vs " + previous.label(), current.from(), current.to(),
                false);
        return answer(AiIntent.COMPARE_PERIODS, text, shown,
                List.of(new AiCard("comparison", "Category changes", rows)));
    }

    private AiReply payee(UUID userId, AiQuestionParser.Parsed p, AiPeriod period) {
        String key = p.payee() != null ? p.payee() : p.unknownTopic();
        if (key == null) {
            return AiReply.of(ReplyType.ANSWER, "Tell me which payee, for example: How much did I pay Swiggy?",
                    List.of(Q_SPENT, Q_WHERE), AiIntent.PAYEE_SEARCH);
        }
        String pattern = "%" + key.toLowerCase(Locale.ROOT).replace("\\", "\\\\").replace("%", "\\%")
                .replace("_", "\\_") + "%";
        List<Object[]> rows = transactions.sumExpenseByNote(userId, pattern, period.from(), period.to());
        BigDecimal sum = rows.isEmpty() ? BigDecimal.ZERO : (BigDecimal) rows.get(0)[0];
        long count = rows.isEmpty() ? 0 : ((Number) rows.get(0)[1]).longValue();
        String shown = titleCase(key);
        String text = count == 0
                ? "I couldn't find any payments to " + shown + " " + phrase(period) + "."
                : "You paid " + shown + " " + MoneyFormat.inr(sum) + " across " + count + " payment"
                + (count == 1 ? "" : "s") + " " + phrase(period) + ".";
        return answer(AiIntent.PAYEE_SEARCH, text, period, List.of());
    }

    private AiReply budgets(UUID userId, AiQuestionParser.Parsed p, AiPeriod period, LocalDate today) {
        YearMonth month = period.allTime() ? YearMonth.from(today) : YearMonth.from(period.from());
        if (p.budgetCreate()) {
            return budgetAdvice(userId, monthOf(today));
        }
        List<BudgetResponse> list = budgetService.status(userId, month);
        if (list.isEmpty()) {
            return answer(AiIntent.BUDGET_STATUS, "You haven't set any budgets yet. You can add one under Budgets.",
                    monthOf(today), List.of());
        }
        BigDecimal hundred = BigDecimal.valueOf(100);
        List<String> over = list.stream().filter(b -> b.percentUsed().compareTo(hundred) >= 0)
                .map(b -> b.category() + " (" + MoneyFormat.inr(b.spent()) + " of "
                        + MoneyFormat.inr(b.monthlyLimit()) + ")").toList();
        List<String> near = list.stream().filter(BudgetResponse::atRisk)
                .filter(b -> b.percentUsed().compareTo(hundred) < 0)
                .map(b -> b.category() + " (" + b.percentUsed().setScale(0, RoundingMode.HALF_UP) + "% used)")
                .toList();
        String text;
        if (!over.isEmpty()) {
            text = "Yes, you're over budget on " + String.join(", ", over) + "."
                    + (near.isEmpty() ? "" : " Close to the limit: " + String.join(", ", near) + ".");
        } else if (!near.isEmpty()) {
            text = "You're not over budget, but you're close to the limit on " + String.join(", ", near) + ".";
        } else {
            text = "No, you're within all your budgets " + (period.allTime() ? "this month" : phrase(period)) + ".";
        }
        List<Map<String, Object>> rows = list.stream().map(b -> row("name", b.category(), "spent", b.spent(),
                "limit", b.monthlyLimit(), "percent", b.percentUsed(), "atRisk", b.atRisk())).toList();
        AiPeriod shown = AiPeriod.of(month.getMonth().getDisplayName(TextStyle.FULL, Locale.ENGLISH),
                month.atDay(1), month.atEndOfMonth());
        return answer(AiIntent.BUDGET_STATUS, text, shown, List.of(new AiCard("budgets", "Budgets", rows)));
    }

    private AiReply budgetAdvice(UUID userId, AiPeriod month) {
        List<Object[]> rows = transactions.sumByCategoryForType(userId, "expense", month.from(), month.to());
        Object[] top = rows.stream().max(Comparator.comparing(r -> (BigDecimal) r[1])).orElse(null);
        if (top == null) {
            return answer(AiIntent.BUDGET_STATUS, "You can set a monthly limit for any category under Budgets. "
                    + "Log some expenses first and I'll suggest one.", month, List.of());
        }
        String name = categories.findById((UUID) top[0]).map(CategoryEntity::getName).orElse("your top category");
        BigDecimal suggested = ((BigDecimal) top[1]).multiply(new BigDecimal("0.9")).setScale(0, RoundingMode.HALF_UP);
        return answer(AiIntent.BUDGET_STATUS, "Your biggest category this month is " + name
                + ". A monthly limit of about " + MoneyFormat.inr(suggested)
                + " would keep it in check. You can set it under Budgets.", month, List.of());
    }

    private AiReply canAfford(UUID userId, AiQuestionParser.Parsed p, AiPeriod month) {
        if (p.amount() == null) {
            return AiReply.of(ReplyType.ANSWER, "Tell me the amount, for example: Can I afford 20000?",
                    List.of(Q_LEFT, Q_BUDGET), AiIntent.CAN_AFFORD);
        }
        BigDecimal income = nz(transactions.sumAmount(userId, "income", month.from(), month.to()));
        BigDecimal expense = nz(transactions.sumAmount(userId, "expense", month.from(), month.to()));
        BigDecimal left = income.subtract(expense);
        BigDecimal amount = p.amount();
        String lead = "This month you've earned " + MoneyFormat.inr(income) + " and spent "
                + MoneyFormat.inr(expense) + ", leaving " + MoneyFormat.inr(left) + ". ";
        String text = left.compareTo(amount) >= 0
                ? lead + "Spending " + MoneyFormat.inr(amount) + " would leave " + MoneyFormat.inr(left.subtract(amount))
                + "." + NOT_ADVICE
                : lead + MoneyFormat.inr(amount) + " is more than that by " + MoneyFormat.inr(amount.subtract(left))
                + "." + NOT_ADVICE;
        return answer(AiIntent.CAN_AFFORD, text, month, List.of());
    }

    private AiReply recurring(UUID userId, LocalDate today) {
        LocalDate from = YearMonth.from(today).minusMonths(5).atDay(1);
        Map<String, List<double[]>> byNote = new HashMap<>();
        for (Object[] r : transactions.monthlyAmountsByNote(userId, from)) {
            byNote.computeIfAbsent((String) r[0], k -> new ArrayList<>())
                    .add(new double[]{((Number) r[1]).doubleValue() * 100 + ((Number) r[2]).doubleValue(),
                            ((Number) r[3]).doubleValue()});
        }
        List<Map<String, Object>> found = new ArrayList<>();
        for (Map.Entry<String, List<double[]>> e : byNote.entrySet()) {
            List<double[]> months = e.getValue();
            if (months.size() < 3) {
                continue;
            }
            double min = months.stream().mapToDouble(m -> m[1]).min().orElse(0);
            double max = months.stream().mapToDouble(m -> m[1]).max().orElse(0);
            double avg = months.stream().mapToDouble(m -> m[1]).average().orElse(0);
            if (avg > 0 && (max - min) <= 0.1 * avg) {
                found.add(row("name", titleCase(e.getKey()), "amount",
                        BigDecimal.valueOf(avg).setScale(2, RoundingMode.HALF_UP), "months", months.size()));
            }
        }
        found.sort(Comparator.comparing((Map<String, Object> m) -> (BigDecimal) m.get("amount")).reversed());
        AiPeriod window = AiPeriod.of("the last 6 months", from, today);
        if (found.isEmpty()) {
            return answer(AiIntent.RECURRING, "I don't see any payments that repeat every month at about the same "
                    + "amount yet.", window, List.of());
        }
        List<Map<String, Object>> top = found.size() > 6 ? found.subList(0, 6) : found;
        String text = "These payments repeat every month at about the same amount: " + top.stream()
                .map(m -> m.get("name") + " about " + MoneyFormat.inr((BigDecimal) m.get("amount")))
                .collect(Collectors.joining(", ")) + ".";
        return answer(AiIntent.RECURRING, text, window, List.of(new AiCard("recurring", "Repeating payments", top)));
    }

    private AiReply tips(UUID userId, AiPeriod month, LocalDate today) {
        List<Object[]> rows = transactions.sumByCategoryForType(userId, "expense", month.from(), month.to());
        List<String> parts = new ArrayList<>();
        if (!rows.isEmpty()) {
            BigDecimal total = rows.stream().map(r -> (BigDecimal) r[1]).reduce(BigDecimal.ZERO, BigDecimal::add);
            Object[] top = rows.stream().max(Comparator.comparing(r -> (BigDecimal) r[1])).orElseThrow();
            String name = categories.findById((UUID) top[0]).map(CategoryEntity::getName).orElse("your top category");
            BigDecimal amount = (BigDecimal) top[1];
            parts.add("Your biggest category this month is " + name + " at " + MoneyFormat.inr(amount) + " ("
                    + pct(amount, total) + "% of your spending). Trimming it by 10% would save about "
                    + MoneyFormat.inr(amount.multiply(new BigDecimal("0.1")).setScale(0, RoundingMode.HALF_UP))
                    + " a month.");
        }
        for (BudgetResponse b : budgetService.status(userId, YearMonth.from(today))) {
            if (b.atRisk()) {
                parts.add("Your " + b.category() + " budget is at "
                        + b.percentUsed().setScale(0, RoundingMode.HALF_UP) + "%.");
            }
        }
        String text = parts.isEmpty() ? "Log a few more transactions and I'll suggest where you can save."
                : String.join(" ", parts);
        return answer(AiIntent.SAVING_TIPS, text, month, List.of());
    }

    // ---- helpers -----------------------------------------------------------------------------------------

    private AiReply answer(AiIntent intent, String text, AiPeriod period, List<AiCard> cards) {
        return new AiReply(ReplyType.ANSWER, text, cards, FOLLOW_UPS.getOrDefault(intent, STARTERS), intent, period);
    }

    private static AiPeriod monthOf(LocalDate today) {
        YearMonth m = YearMonth.from(today);
        return AiPeriod.of("this month", m.atDay(1), m.atEndOfMonth());
    }

    private Map<String, BigDecimal> byName(UUID userId, AiPeriod period) {
        Map<String, BigDecimal> map = new HashMap<>();
        for (Object[] r : transactions.sumExpenseByCategoryName(userId, period.from(), period.to())) {
            map.put((String) r[0], (BigDecimal) r[1]);
        }
        return map;
    }

    private Map<UUID, String> categoryNames(List<UUID> ids) {
        Map<UUID, String> names = new HashMap<>();
        for (CategoryEntity c : categories.findAllById(new HashSet<>(ids))) {
            names.put(c.getId(), c.getName());
        }
        return names;
    }

    /** "this month", "in October", "in total", "between 1 Nov and 15 Nov", "in the last 7 days". */
    static String phrase(AiPeriod p) {
        return p.allTime() ? "in total" : phraseLabel(p);
    }

    private static String phraseLabel(AiPeriod p) {
        String l = p.label();
        if (l.startsWith("this ") || l.startsWith("last ") || l.equals("today") || l.equals("yesterday")) {
            return l;
        }
        if (l.startsWith("the ")) {
            return "in " + l;
        }
        if (l.contains(" - ")) {
            return "between " + l.replace(" - ", " and ");
        }
        return "in " + l;
    }

    private static String titleCase(String s) {
        StringBuilder out = new StringBuilder();
        for (String w : s.split(" ")) {
            if (!w.isEmpty()) {
                out.append(Character.toUpperCase(w.charAt(0))).append(w.substring(1)).append(' ');
            }
        }
        return out.toString().trim();
    }

    private static Map<String, Object> row(Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) {
            m.put((String) kv[i], kv[i + 1]);
        }
        return m;
    }

    private static BigDecimal pct(BigDecimal part, BigDecimal whole) {
        return whole.signum() == 0 ? BigDecimal.ZERO
                : part.multiply(BigDecimal.valueOf(100)).divide(whole, 0, RoundingMode.HALF_UP);
    }

    private static BigDecimal nz(BigDecimal v) {
        return v == null ? BigDecimal.ZERO : v;
    }
}
