package com.expensetracker.core.service.insights;

import com.expensetracker.api.rest.insights.dto.InsightsResponse;
import com.expensetracker.api.rest.insights.dto.InsightsResponse.CategoryShare;
import com.expensetracker.api.rest.insights.dto.InsightsResponse.SeriesPoint;
import com.expensetracker.common.util.IconKeys;
import com.expensetracker.common.util.TimeSupport;
import com.expensetracker.domain.entity.category.CategoryEntity;
import com.expensetracker.domain.repository.category.CategoryRepository;
import com.expensetracker.domain.repository.transaction.TransactionRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

/**
 * Builds the Insights screen's range totals, time series and category breakdown. Sums are
 * computed by grouped SQL queries (per day, per month, per category); only the zero-filling of
 * empty buckets and the folding of daily rows into weeks happens in memory, over at most ~90 rows.
 */
@Service
public class AnalyticsService {

    private static final int TOP_CATEGORIES = 5;
    private static final int WEEKS_IN_3M = 13;
    private static final DateTimeFormatter DAY_LABEL = DateTimeFormatter.ofPattern("d MMM", Locale.ENGLISH);

    private final TransactionRepository transactionRepository;
    private final CategoryRepository categoryRepository;

    public AnalyticsService(TransactionRepository transactionRepository, CategoryRepository categoryRepository) {
        this.transactionRepository = transactionRepository;
        this.categoryRepository = categoryRepository;
    }

    public InsightsResponse insights(UUID userId, String typeParam, String rangeParam) {
        String type = parseType(typeParam);
        String range = rangeParam == null ? "1M" : rangeParam.trim().toUpperCase(Locale.ROOT);
        LocalDate today = TimeSupport.today();

        LocalDate from;
        String bucket;
        switch (range) {
            case "7D" -> { from = today.minusDays(6); bucket = "DAY"; }
            case "1M" -> { from = today.minusDays(29); bucket = "DAY"; }
            case "3M" -> { from = today.minusDays(WEEKS_IN_3M * 7L - 1); bucket = "WEEK"; }
            case "1Y" -> { from = YearMonth.from(today).minusMonths(11).atDay(1); bucket = "MONTH"; }
            case "ALL" -> {
                LocalDate first = transactionRepository.findFirstDate(userId, type);
                from = (first == null ? today : first).withDayOfMonth(1);
                bucket = "MONTH";
            }
            default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "range must be one of 7D, 1M, 3M, 1Y, ALL");
        }

        List<SeriesPoint> series = switch (bucket) {
            case "DAY" -> dailySeries(userId, type, from, today, range);
            case "WEEK" -> weeklySeries(userId, type, from, today);
            default -> monthlySeries(userId, type, from, today);
        };
        BigDecimal total = series.stream().map(SeriesPoint::amount).reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        return new InsightsResponse(type.toUpperCase(Locale.ROOT), range, bucket, from, today, total, series,
                categoryBreakdown(userId, type, from, today));
    }

    private List<SeriesPoint> dailySeries(UUID userId, String type, LocalDate from, LocalDate to, String range) {
        Map<LocalDate, BigDecimal> perDay = perDay(userId, type, from, to);
        boolean weekdayLabels = "7D".equals(range);
        List<SeriesPoint> points = new ArrayList<>();
        for (LocalDate d = from; !d.isAfter(to); d = d.plusDays(1)) {
            String label = weekdayLabels
                    ? d.getDayOfWeek().getDisplayName(TextStyle.SHORT, Locale.ENGLISH)
                    : DAY_LABEL.format(d);
            points.add(new SeriesPoint(label, d, scale(perDay.get(d))));
        }
        return points;
    }

    private List<SeriesPoint> weeklySeries(UUID userId, String type, LocalDate from, LocalDate to) {
        Map<LocalDate, BigDecimal> perDay = perDay(userId, type, from, to);
        BigDecimal[] weeks = new BigDecimal[WEEKS_IN_3M];
        java.util.Arrays.fill(weeks, BigDecimal.ZERO);
        perDay.forEach((date, amount) -> {
            int index = (int) (java.time.temporal.ChronoUnit.DAYS.between(from, date) / 7);
            if (index >= 0 && index < WEEKS_IN_3M) {
                weeks[index] = weeks[index].add(amount);
            }
        });
        List<SeriesPoint> points = new ArrayList<>();
        for (int i = 0; i < WEEKS_IN_3M; i++) {
            LocalDate start = from.plusDays(i * 7L);
            points.add(new SeriesPoint(DAY_LABEL.format(start), start, scale(weeks[i])));
        }
        return points;
    }

    private List<SeriesPoint> monthlySeries(UUID userId, String type, LocalDate from, LocalDate to) {
        Map<YearMonth, BigDecimal> perMonth = new HashMap<>();
        for (Object[] row : transactionRepository.sumByMonthForType(userId, type, from, to)) {
            perMonth.put(YearMonth.of(((Number) row[0]).intValue(), ((Number) row[1]).intValue()),
                    (BigDecimal) row[2]);
        }
        List<SeriesPoint> points = new ArrayList<>();
        for (YearMonth m = YearMonth.from(from); !m.isAfter(YearMonth.from(to)); m = m.plusMonths(1)) {
            points.add(new SeriesPoint(m.getMonth().getDisplayName(TextStyle.SHORT, Locale.ENGLISH),
                    m.atDay(1), scale(perMonth.get(m))));
        }
        return points;
    }

    private Map<LocalDate, BigDecimal> perDay(UUID userId, String type, LocalDate from, LocalDate to) {
        Map<LocalDate, BigDecimal> perDay = new HashMap<>();
        for (Object[] row : transactionRepository.sumByDay(userId, type, from, to)) {
            perDay.put((LocalDate) row[0], (BigDecimal) row[1]);
        }
        return perDay;
    }

    private List<CategoryShare> categoryBreakdown(UUID userId, String type, LocalDate from, LocalDate to) {
        List<Object[]> rows = transactionRepository.sumByCategoryForType(userId, type, from, to);
        if (rows.isEmpty()) {
            return List.of();
        }
        List<UUID> ids = rows.stream().map(r -> (UUID) r[0]).toList();
        Map<UUID, String> names = categoryRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(CategoryEntity::getId, CategoryEntity::getName));

        BigDecimal grand = rows.stream().map(r -> (BigDecimal) r[1]).reduce(BigDecimal.ZERO, BigDecimal::add);
        List<Object[]> sorted = rows.stream()
                .sorted(Comparator.comparing((Object[] r) -> (BigDecimal) r[1]).reversed())
                .toList();

        List<CategoryShare> shares = new ArrayList<>();
        BigDecimal other = BigDecimal.ZERO;
        for (int i = 0; i < sorted.size(); i++) {
            UUID id = (UUID) sorted.get(i)[0];
            BigDecimal amount = (BigDecimal) sorted.get(i)[1];
            if (i < TOP_CATEGORIES) {
                String name = names.getOrDefault(id, "Uncategorized");
                shares.add(new CategoryShare(id, name, IconKeys.forCategory(name), scale(amount), percent(amount, grand)));
            } else {
                other = other.add(amount);
            }
        }
        if (other.signum() > 0) {
            shares.add(new CategoryShare(null, "Other", "other", scale(other), percent(other, grand)));
        }
        return shares;
    }

    private static BigDecimal percent(BigDecimal part, BigDecimal whole) {
        return whole.signum() == 0 ? BigDecimal.ZERO
                : part.multiply(BigDecimal.valueOf(100)).divide(whole, 2, RoundingMode.HALF_UP);
    }

    private static BigDecimal scale(BigDecimal value) {
        return (value == null ? BigDecimal.ZERO : value).setScale(2, RoundingMode.HALF_UP);
    }

    private static String parseType(String type) {
        String t = type == null ? "EXPENSE" : type.trim().toUpperCase(Locale.ROOT);
        return switch (t) {
            case "EXPENSE" -> "expense";
            case "INCOME" -> "income";
            default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "type must be EXPENSE or INCOME");
        };
    }
}
