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
     * Checks whether the given user already has a (non-deleted) transaction imported from the
     * SMS with this exact fingerprint, to skip a repeat import instead of saving a duplicate.
     *
     * @param userId         the owning user's id
     * @param smsFingerprint the SMS fingerprint to check
     * @return true if a matching transaction already exists
     */
    boolean existsByUserIdAndDeletedFalseAndSmsFingerprint(UUID userId, String smsFingerprint);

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

    /** Sync page: rows with updatedAt strictly after {@code since}; sort supplied via the pageable. */
    List<TransactionEntity> findByUserIdAndUpdatedAtAfter(UUID userId, Instant since, Pageable pageable);

    /** Sync page: rows strictly after the (updatedAt, id) cursor; sort supplied via the pageable. */
    @Query("SELECT t FROM TransactionEntity t WHERE t.userId = :userId AND "
            + "(t.updatedAt > :at OR (t.updatedAt = :at AND t.id > :id))")
    List<TransactionEntity> findSyncPageAfterCursor(@Param("userId") UUID userId, @Param("at") Instant at,
                                                    @Param("id") UUID id, Pageable pageable);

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

    interface BalanceTotals {
        BigDecimal getIncome();
        BigDecimal getExpense();
        BigDecimal getBalance();
    }

    @Query(value = """
        select coalesce(sum(case when type='income' and transaction_date between :startDay and :endDay then amount else 0 end),0) as income,
               coalesce(sum(case when type='expense' and transaction_date between :startDay and :endDay then amount else 0 end),0) as expense,
               coalesce(sum(case when type='income' then amount when type='expense' then -amount else 0 end),0) as balance
        from transactions where user_id=:userId and not deleted
        """, nativeQuery = true)
    BalanceTotals balanceTotals(@Param("userId") UUID userId, @Param("startDay") LocalDate startDay,
                                @Param("endDay") LocalDate endDay);


    /** Owned, non-deleted transactions among the given ids (for merge). */
    @Query("SELECT t FROM TransactionEntity t WHERE t.userId = :userId AND t.deleted = false AND t.id IN :ids")
    List<TransactionEntity> findOwnedLive(@Param("userId") UUID userId, @Param("ids") List<UUID> ids);

    /** One grouped row per day with activity: {@code [transactionDate, total]}. */
    @Query("SELECT t.transactionDate, SUM(t.amount) FROM TransactionEntity t WHERE t.userId = :userId "
            + "AND t.deleted = false AND t.type = :type AND t.transactionDate >= :from "
            + "AND t.transactionDate <= :to GROUP BY t.transactionDate")
    List<Object[]> sumByDay(@Param("userId") UUID userId, @Param("type") String type,
                            @Param("from") LocalDate from, @Param("to") LocalDate to);

    /** One grouped row per calendar month with activity: {@code [year, month, total]}. */
    @Query("SELECT YEAR(t.transactionDate), MONTH(t.transactionDate), SUM(t.amount) FROM TransactionEntity t "
            + "WHERE t.userId = :userId AND t.deleted = false AND t.type = :type "
            + "AND t.transactionDate >= :from AND t.transactionDate <= :to "
            + "GROUP BY YEAR(t.transactionDate), MONTH(t.transactionDate)")
    List<Object[]> sumByMonthForType(@Param("userId") UUID userId, @Param("type") String type,
                                     @Param("from") LocalDate from, @Param("to") LocalDate to);

    /** One grouped row per category: {@code [categoryId, total]}, for either transaction type. */
    @Query("SELECT t.categoryId, SUM(t.amount) FROM TransactionEntity t WHERE t.userId = :userId "
            + "AND t.deleted = false AND t.type = :type AND t.transactionDate >= :from "
            + "AND t.transactionDate <= :to GROUP BY t.categoryId")
    List<Object[]> sumByCategoryForType(@Param("userId") UUID userId, @Param("type") String type,
                                        @Param("from") LocalDate from, @Param("to") LocalDate to);

    /** Earliest transaction date of a type, or null when there are none (for the ALL range). */
    @Query("SELECT MIN(t.transactionDate) FROM TransactionEntity t WHERE t.userId = :userId "
            + "AND t.deleted = false AND t.type = :type")
    LocalDate findFirstDate(@Param("userId") UUID userId, @Param("type") String type);

    /** Expense totals per lower-cased category name in a date range: {@code [lowerName, total]}. */
    @Query("SELECT LOWER(c.name), SUM(t.amount) FROM TransactionEntity t JOIN CategoryEntity c "
            + "ON t.categoryId = c.id WHERE t.userId = :userId AND t.deleted = false AND t.type = 'expense' "
            + "AND t.transactionDate >= :from AND t.transactionDate <= :to GROUP BY LOWER(c.name)")
    List<Object[]> sumExpenseByCategoryName(@Param("userId") UUID userId,
                                            @Param("from") LocalDate from, @Param("to") LocalDate to);

    /** A page of distinct transaction dates (newest first) matching the filters: pagination by day. */
    @Query(value = "SELECT DISTINCT t.transactionDate FROM TransactionEntity t WHERE t.userId = :userId "
            + "AND t.deleted = false AND (:type IS NULL OR t.type = :type) "
            + "AND (:filterCategory = false OR t.categoryId IN :categoryIds) ORDER BY t.transactionDate DESC",
            countQuery = "SELECT COUNT(DISTINCT t.transactionDate) FROM TransactionEntity t WHERE t.userId = :userId "
            + "AND t.deleted = false AND (:type IS NULL OR t.type = :type) "
            + "AND (:filterCategory = false OR t.categoryId IN :categoryIds)")
    Page<LocalDate> findDistinctDates(@Param("userId") UUID userId, @Param("type") String type,
                                      @Param("filterCategory") boolean filterCategory,
                                      @Param("categoryIds") List<UUID> categoryIds, Pageable pageable);

    /** All matching transactions on the given dates, newest first. */
    @Query("SELECT t FROM TransactionEntity t WHERE t.userId = :userId AND t.deleted = false "
            + "AND t.transactionDate IN :dates AND (:type IS NULL OR t.type = :type) "
            + "AND (:filterCategory = false OR t.categoryId IN :categoryIds) "
            + "ORDER BY t.transactionDate DESC, t.createdAt DESC")
    List<TransactionEntity> findForDates(@Param("userId") UUID userId, @Param("dates") List<LocalDate> dates,
                                         @Param("type") String type,
                                         @Param("filterCategory") boolean filterCategory,
                                         @Param("categoryIds") List<UUID> categoryIds);

    /** Expense notes+amounts that repeat in at least {@code minMonths} distinct months: {@code [note, amount, months]}. */
    @Query("SELECT LOWER(t.note), t.amount, COUNT(DISTINCT (YEAR(t.transactionDate) * 100 + MONTH(t.transactionDate))) "
            + "FROM TransactionEntity t WHERE t.userId = :userId AND t.deleted = false AND t.type = 'expense' "
            + "AND t.note IS NOT NULL AND LENGTH(TRIM(t.note)) > 0 AND t.transactionDate >= :from "
            + "GROUP BY LOWER(t.note), t.amount "
            + "HAVING COUNT(DISTINCT (YEAR(t.transactionDate) * 100 + MONTH(t.transactionDate))) >= :minMonths "
            + "ORDER BY t.amount DESC")
    List<Object[]> findRecurringExpenses(@Param("userId") UUID userId, @Param("from") LocalDate from,
                                         @Param("minMonths") long minMonths, Pageable pageable);

    /** The largest transactions of a type in a date range (use a page of size 1 for the single largest). */
    @Query("SELECT t FROM TransactionEntity t WHERE t.userId = :userId AND t.deleted = false AND t.type = :type "
            + "AND t.transactionDate >= :from AND t.transactionDate <= :to "
            + "ORDER BY t.amount DESC, t.transactionDate DESC")
    List<TransactionEntity> findLargest(@Param("userId") UUID userId, @Param("type") String type,
                                        @Param("from") LocalDate from, @Param("to") LocalDate to, Pageable pageable);

    /** Total and count of one user's expenses whose note matches a LIKE pattern: {@code [sum, count]}. */
    @Query("SELECT COALESCE(SUM(t.amount), 0), COUNT(t) FROM TransactionEntity t WHERE t.userId = :userId "
            + "AND t.deleted = false AND t.type = 'expense' AND t.transactionDate >= :from "
            + "AND t.transactionDate <= :to AND LOWER(t.note) LIKE :pattern ESCAPE '\\'")
    List<Object[]> sumExpenseByNote(@Param("userId") UUID userId, @Param("pattern") String pattern,
                                    @Param("from") LocalDate from, @Param("to") LocalDate to);

    /** Distinct lower-cased notes (payee names), most recently used first. Bounded by the page size. */
    @Query("SELECT LOWER(TRIM(t.note)) FROM TransactionEntity t WHERE t.userId = :userId AND t.deleted = false "
            + "AND t.note IS NOT NULL AND LENGTH(TRIM(t.note)) > 0 "
            + "GROUP BY LOWER(TRIM(t.note)) ORDER BY MAX(t.transactionDate) DESC")
    List<String> findRecentPayeeNotes(@Param("userId") UUID userId, Pageable pageable);

    /** Per-note, per-month average expense: {@code [note, year, month, avgAmount]}, for spotting subscriptions. */
    @Query("SELECT LOWER(TRIM(t.note)), YEAR(t.transactionDate), MONTH(t.transactionDate), AVG(t.amount) "
            + "FROM TransactionEntity t WHERE t.userId = :userId AND t.deleted = false AND t.type = 'expense' "
            + "AND t.note IS NOT NULL AND LENGTH(TRIM(t.note)) > 0 AND t.transactionDate >= :from "
            + "GROUP BY LOWER(TRIM(t.note)), YEAR(t.transactionDate), MONTH(t.transactionDate)")
    List<Object[]> monthlyAmountsByNote(@Param("userId") UUID userId, @Param("from") LocalDate from);
}
