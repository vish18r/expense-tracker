package com.expensetracker.core.service.dashboard;

import com.expensetracker.common.util.TimeSupport;
import com.expensetracker.domain.entity.category.CategoryEntity;
import com.expensetracker.domain.repository.category.CategoryRepository;
import com.expensetracker.api.rest.dashboard.dto.CategoryBreakdownItem;
import com.expensetracker.api.rest.dashboard.dto.DashboardOverviewResponse;
import com.expensetracker.api.rest.dashboard.dto.DashboardResponse;
import com.expensetracker.api.rest.dashboard.dto.TrendItem;
import com.expensetracker.domain.repository.transaction.TransactionRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Service layer computing the authenticated user's dashboard: a month's income/expense
 * totals, savings rate, average daily spend, top expense categories, and a multi-month trend.
 * All aggregation is pushed into the database via {@link TransactionRepository}'s grouped queries.
 */
@Service
public class DashboardService {

    private static final int TOP_CATEGORY_LIMIT = 5;

    private final com.expensetracker.PersonalLedger personal;
    private final TransactionRepository transactionRepository;
    private final CategoryRepository categoryRepository;

    /**
     * Creates the service with its repository dependencies.
     *
     * @param transactionRepository repository for persisted transactions
     * @param categoryRepository    repository for persisted categories, used to resolve category names
     */
    public DashboardService(com.expensetracker.PersonalLedger personal, TransactionRepository transactionRepository, CategoryRepository categoryRepository) {
        this.personal = personal;
        this.transactionRepository = transactionRepository;
        this.categoryRepository = categoryRepository;
    }

    /**
     * Computes the dashboard for the given user and month.
     *
     * @param userId  the owning user's id
     * @param monthStr the month to report on, in {@code YYYY-MM} format
     * @param months  how many months (including the requested one) the trend should cover
     * @return the computed {@link DashboardResponse}
     * @throws ResponseStatusException 400 if the month is not in {@code YYYY-MM} format
     */
    public DashboardResponse getDashboard(UUID userId, String monthStr, int months) {
        YearMonth requestedMonth = parseMonth(monthStr);
        LocalDate from = requestedMonth.atDay(1);
        LocalDate to = requestedMonth.atEndOfMonth();

        BigDecimal income = nullToZero(transactionRepository.sumAmount(userId, "income", from, to));
        BigDecimal expense = nullToZero(transactionRepository.sumAmount(userId, "expense", from, to));
        BigDecimal net = income.subtract(expense);

        BigDecimal savingsRatePercent = income.signum() == 0
                ? null
                : net.divide(income, 4, RoundingMode.HALF_UP)
                        .multiply(BigDecimal.valueOf(100))
                        .setScale(2, RoundingMode.HALF_UP);

        int daysCounted = resolveDaysCounted(requestedMonth);
        BigDecimal averageDailySpend = daysCounted == 0
                ? BigDecimal.ZERO
                : expense.divide(BigDecimal.valueOf(daysCounted), 2, RoundingMode.HALF_UP);

        List<CategoryBreakdownItem> byCategory = buildByCategory(userId, from, to, expense);
        List<TrendItem> trend = buildTrend(userId, requestedMonth, months);

        return new DashboardResponse(
                monthStr,
                income.setScale(2, RoundingMode.HALF_UP),
                expense.setScale(2, RoundingMode.HALF_UP),
                net.setScale(2, RoundingMode.HALF_UP),
                savingsRatePercent,
                averageDailySpend,
                daysCounted,
                byCategory,
                trend
        );
    }

    /**
     * Resolves how many days to divide expense by for average daily spend: today's day-of-month
     * for the current month, or the full length of a past month.
     *
     * @param requestedMonth the month being reported on
     * @return the number of days to use as the divisor
     */
    private int resolveDaysCounted(YearMonth requestedMonth) {
        YearMonth currentMonth = YearMonth.now();
        if (requestedMonth.equals(currentMonth)) {
            return LocalDate.now().getDayOfMonth();
        }
        return requestedMonth.lengthOfMonth();
    }

    private List<CategoryBreakdownItem> buildByCategory(UUID userId, LocalDate from, LocalDate to,
                                                          BigDecimal totalExpense) {
        List<Object[]> rows = transactionRepository.sumExpenseByCategory(userId, from, to);
        if (rows.isEmpty()) {
            return List.of();
        }

        List<UUID> categoryIds = rows.stream().map(row -> (UUID) row[0]).toList();
        Map<UUID, String> namesById = categoryRepository.findAllById(categoryIds).stream()
                .collect(Collectors.toMap(CategoryEntity::getId, CategoryEntity::getName));

        return rows.stream()
                .map(row -> toBreakdownItem(row, namesById, totalExpense))
                .sorted(Comparator.comparing(CategoryBreakdownItem::total).reversed())
                .limit(TOP_CATEGORY_LIMIT)
                .toList();
    }

    private CategoryBreakdownItem toBreakdownItem(Object[] row, Map<UUID, String> namesById,
                                                   BigDecimal totalExpense) {
        UUID categoryId = (UUID) row[0];
        BigDecimal total = (BigDecimal) row[1];
        String name = namesById.getOrDefault(categoryId, "Uncategorized");

        BigDecimal percent = totalExpense.signum() == 0
                ? BigDecimal.ZERO
                : total.divide(totalExpense, 4, RoundingMode.HALF_UP)
                        .multiply(BigDecimal.valueOf(100))
                        .setScale(2, RoundingMode.HALF_UP);

        return new CategoryBreakdownItem(name, total.setScale(2, RoundingMode.HALF_UP), percent);
    }

    private List<TrendItem> buildTrend(UUID userId, YearMonth requestedMonth, int months) {
        YearMonth start = requestedMonth.minusMonths(months - 1L);
        LocalDate from = start.atDay(1);
        LocalDate to = requestedMonth.atEndOfMonth();

        List<Object[]> rows = transactionRepository.sumByMonthAndType(userId, from, to);

        Map<YearMonth, BigDecimal> incomeByMonth = new HashMap<>();
        Map<YearMonth, BigDecimal> expenseByMonth = new HashMap<>();
        for (Object[] row : rows) {
            YearMonth ym = YearMonth.of(((Number) row[0]).intValue(), ((Number) row[1]).intValue());
            String type = (String) row[2];
            BigDecimal total = (BigDecimal) row[3];
            if ("income".equals(type)) {
                incomeByMonth.put(ym, total);
            } else {
                expenseByMonth.put(ym, total);
            }
        }

        List<TrendItem> trend = new ArrayList<>();
        for (int i = 0; i < months; i++) {
            YearMonth ym = start.plusMonths(i);
            BigDecimal income = incomeByMonth.getOrDefault(ym, BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
            BigDecimal expense = expenseByMonth.getOrDefault(ym, BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
            trend.add(new TrendItem(ym.toString(), income, expense));
        }
        return trend;
    }

    /**
     * Computes the home-screen overview for the given user and month. All day boundaries are in
     * Asia/Kolkata. The two 7-day windows come from one grouped (per-day) query.
     *
     * @param userId   the owning user's id
     * @param monthStr the month for income/expense/savings, in {@code YYYY-MM} format
     * @return the computed {@link DashboardOverviewResponse}
     * @throws ResponseStatusException 400 if the month is not in {@code YYYY-MM} format
     */
    public DashboardOverviewResponse getOverview(UUID userId, String monthStr) {
        YearMonth month = parseMonth(monthStr);
        LocalDate from = month.atDay(1);
        LocalDate to = month.atEndOfMonth();

        var totals = transactionRepository.balanceTotals(userId, from, to);
        BigDecimal monthIncome = totals.getIncome();
        BigDecimal monthExpense = totals.getExpense();
        BigDecimal balance = totals.getBalance().subtract(personal.outstanding(userId));

        LocalDate today = TimeSupport.today();
        LocalDate windowStart = today.minusDays(6);
        LocalDate previousStart = today.minusDays(13);

        Map<LocalDate, BigDecimal> perDay = new HashMap<>();
        for (Object[] row : transactionRepository.sumByDay(userId, "expense", previousStart, today)) {
            perDay.put((LocalDate) row[0], (BigDecimal) row[1]);
        }

        List<BigDecimal> last7 = new ArrayList<>(7);
        BigDecimal thisWeek = BigDecimal.ZERO;
        for (int i = 0; i < 7; i++) {
            BigDecimal day = perDay.getOrDefault(windowStart.plusDays(i), BigDecimal.ZERO);
            last7.add(day.setScale(2, RoundingMode.HALF_UP));
            thisWeek = thisWeek.add(day);
        }
        BigDecimal previousWeek = BigDecimal.ZERO;
        for (int i = 0; i < 7; i++) {
            previousWeek = previousWeek.add(perDay.getOrDefault(previousStart.plusDays(i), BigDecimal.ZERO));
        }

        BigDecimal percentChange = previousWeek.signum() == 0
                ? null
                : thisWeek.subtract(previousWeek)
                        .divide(previousWeek, 4, RoundingMode.HALF_UP)
                        .multiply(BigDecimal.valueOf(100))
                        .setScale(2, RoundingMode.HALF_UP);

        return new DashboardOverviewResponse(
                monthStr,
                balance.setScale(2, RoundingMode.HALF_UP),
                monthIncome.setScale(2, RoundingMode.HALF_UP),
                monthExpense.setScale(2, RoundingMode.HALF_UP),
                monthIncome.subtract(monthExpense).setScale(2, RoundingMode.HALF_UP),
                thisWeek.setScale(2, RoundingMode.HALF_UP),
                percentChange,
                windowStart,
                last7);
    }

    private BigDecimal nullToZero(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }

    private YearMonth parseMonth(String month) {
        try {
            return YearMonth.parse(month);
        } catch (DateTimeParseException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "month must be in YYYY-MM format");
        }
    }
}
