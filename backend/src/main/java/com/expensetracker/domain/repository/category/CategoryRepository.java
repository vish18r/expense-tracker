package com.expensetracker.domain.repository.category;


import com.expensetracker.domain.entity.category.CategoryEntity;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * @author
 * @version 1.0
 */
public interface CategoryRepository extends JpaRepository<CategoryEntity, UUID> {

    /**
     * Finds a paginated list of non-deleted categories owned by the given user.
     *
     * @param userId   the owning user's id
     * @param pageable paging and sorting information
     * @return the requested page of categories
     */
    Page<CategoryEntity> findByUserIdAndDeletedFalse(UUID userId, Pageable pageable);

    /**
     * Finds all non-deleted categories owned by the given user, unpaginated, for export.
     *
     * @param userId the owning user's id
     * @return all matching categories
     */
    List<CategoryEntity> findByUserIdAndDeletedFalse(UUID userId);

    /**
     * Finds a category by id, scoped to its owning user.
     *
     * @param id     the category id
     * @param userId the owning user's id
     * @return the matching category, if any
     */
    Optional<CategoryEntity> findByIdAndUserId(UUID id, UUID userId);

    /** Sync fallback: the user's live category with this name and type (e.g. "Other"), oldest first. */
    Optional<CategoryEntity> findFirstByUserIdAndNameIgnoreCaseAndTypeIgnoreCaseAndDeletedFalseOrderByCreatedAtAsc(
            UUID userId, String name, String type);

    /** Sync fallback: any live category of this type for the user, oldest first. */
    Optional<CategoryEntity> findFirstByUserIdAndTypeIgnoreCaseAndDeletedFalseOrderByCreatedAtAsc(UUID userId, String type);

    /**
     * Finds all categories (including soft-deleted) for the given user changed after the given instant,
     * for incremental sync.
     *
     * @param userId the owning user's id
     * @param since  the lower bound (exclusive) on last-updated time
     * @return matching categories
     */
    List<CategoryEntity> findByUserIdAndUpdatedAtAfter(UUID userId, Instant since);

    /** Sync page: rows with updatedAt strictly after {@code since}; sort supplied via the pageable. */
    List<CategoryEntity> findByUserIdAndUpdatedAtAfter(UUID userId, Instant since, Pageable pageable);

    /** Sync page: rows strictly after the (updatedAt, id) cursor; sort supplied via the pageable. */
    @Query("SELECT c FROM CategoryEntity c WHERE c.userId = :userId AND "
            + "(c.updatedAt > :at OR (c.updatedAt = :at AND c.id > :id))")
    List<CategoryEntity> findSyncPageAfterCursor(@Param("userId") UUID userId, @Param("at") Instant at,
                                                 @Param("id") UUID id, Pageable pageable);
}
