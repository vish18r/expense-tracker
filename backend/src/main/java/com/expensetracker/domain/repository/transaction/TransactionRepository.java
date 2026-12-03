package com.expensetracker.domain.repository.transaction;


import com.expensetracker.domain.entity.transaction.TransactionEntity;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * @author
 * @version 1.0
 */
public interface TransactionRepository extends JpaRepository<TransactionEntity, UUID> {

    /**
     * Finds a paginated list of non-deleted transactions owned by the given user.
     *
     * @param userId   the owning user's id
     * @param pageable paging and sorting information
     * @return the requested page of transactions
     */
    Page<TransactionEntity> findByUserIdAndDeletedFalse(UUID userId, Pageable pageable);

    /**
     * Finds all non-deleted transactions owned by the given user, unpaginated, for export.
     *
     * @param userId the owning user's id
     * @return all matching transactions
     */
    List<TransactionEntity> findByUserIdAndDeletedFalse(UUID userId);

    /**
     * Finds a transaction by id, scoped to its owning user.
     *
     * @param id     the transaction id
     * @param userId the owning user's id
     * @return the matching transaction, if any
     */
    Optional<TransactionEntity> findByIdAndUserId(UUID id, UUID userId);

    /**
     * Checks whether the given user has at least one non-deleted transaction dated today, for
     * the daily reminder job's "already logged today" skip check.
     *
     * @param userId the owning user's id
     * @param date   the date to check (today, in the job's timezone)
     * @return true if a matching transaction exists
     */
    boolean existsByUserIdAndDeletedFalseAndTransactionDate(UUID userId, LocalDate date);

    /**
     * Finds non-deleted transactions for the given user within a date range, for summary aggregation.
     *
     * @param userId the owning user's id
     * @param from   the inclusive start date
     * @param to     the inclusive end date
     * @return matching transactions
     */
    @Query("SELECT t FROM TransactionEntity t WHERE t.userId = :userId AND t.deleted = false "
            + "AND t.transactionDate >= :from AND t.transactionDate <= :to")
    List<TransactionEntity> findForSummary(@Param("userId") UUID userId,
                                      @Param("from") LocalDate from,
                                      @Param("to") LocalDate to);

    /**
     * Finds all transactions (including soft-deleted) for the given user changed after the given instant,
     * for incremental sync.
     *
     * @param userId the owning user's id
     * @param since  the lower bound (exclusive) on last-updated time
     * @return matching transactions
     */
    List<TransactionEntity> findByUserIdAndUpdatedAtAfter(UUID userId, Instant since);

    /**
     * Finds a paginated, optionally month- and search-filtered list of non-deleted transactions
     * owned by the given user.
     *
     * @param userId   the owning user's id
     * @param from     the inclusive start date to filter to, or null for no lower bound
     * @param to       the inclusive end date to filter to, or null for no upper bound
     * @param search   case-insensitive text to search for in the note field, or null for no filter
     * @param pageable paging and sorting information
     * @return the requested page of transactions
     */
    @Query("SELECT t FROM TransactionEntity t WHERE t.userId = :userId AND t.deleted = false "
            + "AND (:from IS NULL OR t.transactionDate >= :from) "
            + "AND (:to IS NULL OR t.transactionDate <= :to) "
            + "AND (:search IS NULL OR LOWER(t.note) LIKE LOWER(CONCAT('%', :search, '%')))")
    Page<TransactionEntity> findFiltered(@Param("userId") UUID userId,
                                    @Param("from") LocalDate from,
                                    @Param("to") LocalDate to,
                                    @Param("search") String search,
                                    Pageable pageable);

    /**
     * Sums non-deleted transaction amounts for the given user, type, and date range, as a single
     * database aggregate, for dashboard totals.
     *
     * @param userId the owning user's id
     * @param type   the transaction type ({@code "income"} or {@code "expense"})
     * @param from   the inclusive start date
     * @param to     the inclusive end date
     * @return the summed amount, or null if no matching rows exist
     */
    @Query("SELECT SUM(t.amount) FROM TransactionEntity t WHERE t.userId = :userId AND t.deleted = false "
            + "AND t.type = :type AND t.transactionDate >= :from AND t.transactionDate <= :to")
    BigDecimal sumAmount(@Param("userId") UUID userId,
                                    @Param("type") String type,
                                    @Param("from") LocalDate from,
                                    @Param("to") LocalDate to);

    /**
     * Sums non-deleted transaction amounts assigned to the given account, by type, as a single
     * database aggregate, for an account's computed balance.
     *
     * @param accountId the account's id
     * @param type      the transaction type ({@code "income"} or {@code "expense"})
     * @return the summed amount, or null if no matching rows exist
     */
    @Query("SELECT SUM(t.amount) FROM TransactionEntity t WHERE t.accountId = :accountId AND t.deleted = false AND t.type = :type")
    BigDecimal sumAmountByAccount(@Param("accountId") UUID accountId, @Param("type") String type);

    /**
     * Sums non-deleted expense amounts for the given user and date range, grouped by category,
     * as a single database aggregate, for the dashboard's category breakdown.
     *
     * @param userId the owning user's id
     * @param from   the inclusive start date
     * @param to     the inclusive end date
     * @return one row per category: {@code [categoryId, total]}
     */
    @Query("SELECT t.categoryId, SUM(t.amount) FROM TransactionEntity t WHERE t.userId = :userId AND t.deleted = false "
            + "AND t.type = 'expense' AND t.transactionDate >= :from AND t.transactionDate <= :to "
            + "GROUP BY t.categoryId")
    List<Object[]> sumExpenseByCategory(@Param("userId") UUID userId,
                                         @Param("from") LocalDate from,
                                         @Param("to") LocalDate to);

    /**
     * Sums non-deleted income and expense amounts for the given user and date range, grouped by
     * calendar month, as a single database aggregate, for the dashboard's trend chart.
     *
     * @param userId the owning user's id
     * @param from   the inclusive start date
     * @param to     the inclusive end date
     * @return one row per (month, type): {@code [year, month, type, total]}
     */
    @Query("SELECT YEAR(t.transactionDate), MONTH(t.transactionDate), t.type, SUM(t.amount) "
            + "FROM TransactionEntity t WHERE t.userId = :userId AND t.deleted = false "
            + "AND t.transactionDate >= :from AND t.transactionDate <= :to "
            + "GROUP BY YEAR(t.transactionDate), MONTH(t.transactionDate), t.type")
    List<Object[]> sumByMonthAndType(@Param("userId") UUID userId,
                                      @Param("from") LocalDate from,
                                      @Param("to") LocalDate to);
}
