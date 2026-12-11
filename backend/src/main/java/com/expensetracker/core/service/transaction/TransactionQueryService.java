package com.expensetracker.core.service.transaction;

import com.expensetracker.api.rest.transaction.dto.GroupedTransactionsResponse;
import com.expensetracker.api.rest.transaction.dto.GroupedTransactionsResponse.DaySection;
import com.expensetracker.api.rest.transaction.dto.GroupedTransactionsResponse.Item;
import com.expensetracker.api.rest.transaction.dto.TransactionDetailResponse;
import com.expensetracker.common.util.IconKeys;
import com.expensetracker.common.util.PageRequestSupport;
import com.expensetracker.common.util.TimeSupport;
import com.expensetracker.domain.entity.category.CategoryEntity;
import com.expensetracker.domain.entity.transaction.TransactionEntity;
import com.expensetracker.domain.repository.category.CategoryRepository;
import com.expensetracker.domain.repository.transaction.TransactionRepository;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

/** Read models for the Transactions list (grouped by day) and the Transaction details screen. */
@Service
public class TransactionQueryService {

    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("h:mm a", Locale.ENGLISH);
    private static final DateTimeFormatter DATE_LABEL = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH);
    private static final List<UUID> NO_IDS = List.of(new UUID(0L, 0L));

    private final TransactionRepository transactionRepository;
    private final CategoryRepository categoryRepository;

    public TransactionQueryService(TransactionRepository transactionRepository,
                                   CategoryRepository categoryRepository) {
        this.transactionRepository = transactionRepository;
        this.categoryRepository = categoryRepository;
    }

    /**
     * Day-grouped transactions, paginated by day.
     *
     * @param type     "income", "expense", or null/"all" for both
     * @param category a category id or (case-insensitive) name, or null for all categories
     */
    public GroupedTransactionsResponse grouped(UUID userId, String type, String category, int page, int size) {
        var pageable = PageRequestSupport.of(page, size);
        String typeFilter = parseType(type);

        boolean filterCategory = category != null && !category.isBlank();
        List<UUID> categoryIds = NO_IDS;
        if (filterCategory) {
            categoryIds = resolveCategoryIds(userId, category.trim());
            if (categoryIds.isEmpty()) {
                return new GroupedTransactionsResponse(List.of(), pageable.getPageNumber(), pageable.getPageSize(),
                        0, 0, false);
            }
        }

        Page<LocalDate> dates = transactionRepository.findDistinctDates(userId, typeFilter, filterCategory,
                categoryIds, pageable);
        if (dates.isEmpty()) {
            return new GroupedTransactionsResponse(List.of(), pageable.getPageNumber(), pageable.getPageSize(),
                    dates.getTotalPages(), dates.getTotalElements(), false);
        }

        List<TransactionEntity> rows = transactionRepository.findForDates(userId, dates.getContent(), typeFilter,
                filterCategory, categoryIds);
        Map<UUID, String> names = categoryNames(rows.stream().map(TransactionEntity::getCategoryId).distinct().toList());

        Map<LocalDate, List<Item>> byDay = new LinkedHashMap<>();
        for (LocalDate d : dates.getContent()) {
            byDay.put(d, new ArrayList<>());
        }
        for (TransactionEntity t : rows) {
            byDay.get(t.getTransactionDate()).add(toItem(t, names.getOrDefault(t.getCategoryId(), "Uncategorized")));
        }

        LocalDate today = TimeSupport.today();
        List<DaySection> sections = byDay.entrySet().stream()
                .map(e -> new DaySection(label(e.getKey(), today), e.getKey(), e.getValue()))
                .toList();
        return new GroupedTransactionsResponse(sections, dates.getNumber(), dates.getSize(), dates.getTotalPages(),
                dates.getTotalElements(), dates.hasNext());
    }

    /** Detail for one of the user's own transactions; 404 if missing, deleted, or not theirs. */
    public TransactionDetailResponse detail(UUID userId, UUID transactionId) {
        TransactionEntity t = transactionRepository.findByIdAndUserId(transactionId, userId)
                .filter(x -> !x.isDeleted())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "TransactionEntity not found"));
        String category = categoryNames(List.of(t.getCategoryId())).getOrDefault(t.getCategoryId(), "Uncategorized");
        boolean expense = "expense".equals(t.getType());
        return new TransactionDetailResponse(
                t.getId(), t.getCategoryId(), category, t.getType(), t.getAmount(),
                expense ? t.getAmount().negate() : t.getAmount(),
                t.getNote(), t.getPayment(), t.getSmsSender(), t.getTransactionDate(), timeOf(t),
                reference(t.getId()), IconKeys.forCategory(category), t.getCreatedAt(), t.getUpdatedAt());
    }

    static String label(LocalDate date, LocalDate today) {
        if (date.equals(today)) {
            return "Today";
        }
        if (date.equals(today.minusDays(1))) {
            return "Yesterday";
        }
        return DATE_LABEL.format(date);
    }

    static String reference(UUID id) {
        return "TX-" + id.toString().replace("-", "").substring(0, 8).toUpperCase(Locale.ROOT);
    }

    private Item toItem(TransactionEntity t, String category) {
        String time = timeOf(t);
        String payee = t.getSmsSender();
        String title = (t.getNote() != null && !t.getNote().isBlank()) ? t.getNote().trim() : category;
        String detail = payee != null && !payee.isBlank() ? payee
                : (t.getPayment() != null && !t.getPayment().isBlank() ? t.getPayment() : null);
        String subtitle = detail == null ? time : time + " \u00b7 " + detail;
        BigDecimal signed = "expense".equals(t.getType()) ? t.getAmount().negate() : t.getAmount();
        return new Item(t.getId(), title, subtitle, signed, t.getType(), category, t.getCategoryId(),
                t.getPayment(), IconKeys.forCategory(category), time);
    }

    private static String timeOf(TransactionEntity t) {
        Instant at = t.getSmsReceivedAt() != null ? t.getSmsReceivedAt() : t.getCreatedAt();
        return TIME.format(TimeSupport.inIst(at));
    }

    private Map<UUID, String> categoryNames(List<UUID> ids) {
        return categoryRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(CategoryEntity::getId, CategoryEntity::getName, (a, b) -> a));
    }

    private List<UUID> resolveCategoryIds(UUID userId, String category) {
        try {
            return List.of(UUID.fromString(category));
        } catch (IllegalArgumentException notAnId) {
            return categoryRepository.findByUserIdAndDeletedFalse(userId).stream()
                    .filter(c -> c.getName().equalsIgnoreCase(category))
                    .map(CategoryEntity::getId)
                    .toList();
        }
    }

    private static String parseType(String type) {
        if (type == null || type.isBlank() || "all".equalsIgnoreCase(type)) {
            return null;
        }
        String t = type.trim().toLowerCase(Locale.ROOT);
        if (!t.equals("income") && !t.equals("expense")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "type must be income, expense or all");
        }
        return t;
    }
}
