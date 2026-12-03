package com.expensetracker.core.service.transaction;


import com.expensetracker.domain.entity.transaction.TransactionEntity;
import com.expensetracker.domain.repository.transaction.TransactionRepository;
import com.expensetracker.api.rest.transaction.dto.SummaryResponse;
import com.expensetracker.api.rest.transaction.dto.TransactionRequest;
import com.expensetracker.api.rest.transaction.dto.TransactionResponse;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Service layer for transaction business logic, scoped to the authenticated user.
 */
@Service
public class TransactionService {

    private final TransactionRepository transactionRepository;

    /**
     * Creates the service with its repository dependency.
     *
     * @param transactionRepository repository for persisted transactions
     */
    public TransactionService(TransactionRepository transactionRepository) {
        this.transactionRepository = transactionRepository;
    }

    /**
     * Lists non-deleted transactions owned by the given user.
     *
     * @param userId   the owning user's id
     * @param pageable paging information
     * @return a page of {@link TransactionResponse}
     */
    public Page<TransactionResponse> list(UUID userId, Pageable pageable) {
        return transactionRepository.findByUserIdAndDeletedFalse(userId, pageable).map(TransactionResponse::from);
    }

    /**
     * Lists non-deleted transactions owned by the given user, optionally filtered to a month
     * and/or a free-text search over the note field.
     *
     * @param userId   the owning user's id
     * @param month    the month to filter to, in {@code YYYY-MM} format, or null/blank for all months
     * @param search   free text to search for in the note field (case-insensitive), or null/blank for none
     * @param pageable paging information
     * @return a page of {@link TransactionResponse}
     * @throws ResponseStatusException 400 if the month is not in {@code YYYY-MM} format
     */
    public Page<TransactionResponse> list(UUID userId, String month, String search, Pageable pageable) {
        LocalDate from = null;
        LocalDate to = null;
        if (month != null && !month.isBlank()) {
            YearMonth yearMonth = parseMonth(month);
            from = yearMonth.atDay(1);
            to = yearMonth.atEndOfMonth();
        }

        String normalizedSearch = (search == null || search.isBlank()) ? null : search.trim();

        return transactionRepository.findFiltered(userId, from, to, normalizedSearch, pageable)
                .map(TransactionResponse::from);
    }

    /**
     * Fetches a single transaction owned by the given user.
     *
     * @param userId        the owning user's id
     * @param transactionId the transaction to fetch
     * @return the matching transaction
     * @throws ResponseStatusException 404 if no such transaction exists for this user
     */
    public TransactionResponse get(UUID userId, UUID transactionId) {
        return TransactionResponse.from(findOwned(userId, transactionId));
    }

    /**
     * Creates a new transaction owned by the given user.
     *
     * @param userId  the owning user's id
     * @param request the transaction fields
     * @return the created transaction
     */
    public TransactionResponse create(UUID userId, TransactionRequest request) {
        TransactionEntity transaction = new TransactionEntity(
                userId, request.categoryId(), request.type(), request.amount(),
                request.note(), request.payment(), request.transactionDate()
        );
        transactionRepository.save(transaction);
        return TransactionResponse.from(transaction);
    }

    /**
     * Updates an existing transaction owned by the given user.
     *
     * @param userId        the owning user's id
     * @param transactionId the transaction to update
     * @param request       the new transaction fields
     * @return the updated transaction
     * @throws ResponseStatusException 404 if no such transaction exists for this user
     */
    public TransactionResponse update(UUID userId, UUID transactionId, TransactionRequest request) {
        TransactionEntity transaction = findOwned(userId, transactionId);
        transaction.setCategoryId(request.categoryId());
        transaction.setType(request.type());
        transaction.setAmount(request.amount());
        transaction.setNote(request.note());
        transaction.setPayment(request.payment());
        transaction.setTransactionDate(request.transactionDate());
        transactionRepository.save(transaction);
        return TransactionResponse.from(transaction);
    }

    /**
     * Soft-deletes a transaction owned by the given user.
     *
     * @param userId        the owning user's id
     * @param transactionId the transaction to delete
     * @throws ResponseStatusException 404 if no such transaction exists for this user
     */
    public void delete(UUID userId, UUID transactionId) {
        TransactionEntity transaction = findOwned(userId, transactionId);
        transaction.markDeleted();
        transactionRepository.save(transaction);
    }

    /**
     * Summarizes income, expense, and per-category totals for the given user and month.
     *
     * @param userId the owning user's id
     * @param month  the month to summarize, in {@code YYYY-MM} format
     * @return the computed {@link SummaryResponse}
     * @throws ResponseStatusException 400 if the month is not in {@code YYYY-MM} format
     */
    public SummaryResponse summarize(UUID userId, String month) {
        YearMonth yearMonth = parseMonth(month);
        LocalDate from = yearMonth.atDay(1);
        LocalDate to = yearMonth.atEndOfMonth();

        var transactions = transactionRepository.findForSummary(userId, from, to);

        BigDecimal income = BigDecimal.ZERO;
        BigDecimal expense = BigDecimal.ZERO;
        Map<UUID, BigDecimal> byCategory = new HashMap<>();

        for (TransactionEntity transaction : transactions) {
            if ("income".equals(transaction.getType())) {
                income = income.add(transaction.getAmount());
            } else {
                expense = expense.add(transaction.getAmount());
            }
            byCategory.merge(transaction.getCategoryId(), transaction.getAmount(), BigDecimal::add);
        }

        return new SummaryResponse(month, income, expense, income.subtract(expense), byCategory);
    }

    private YearMonth parseMonth(String month) {
        try {
            return YearMonth.parse(month);
        } catch (DateTimeParseException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "month must be in YYYY-MM format");
        }
    }

    private TransactionEntity findOwned(UUID userId, UUID transactionId) {
        return transactionRepository.findByIdAndUserId(transactionId, userId)
                .filter(t -> !t.isDeleted())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "TransactionEntity not found"));
    }
}
