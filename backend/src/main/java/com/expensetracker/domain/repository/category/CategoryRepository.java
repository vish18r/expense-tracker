package com.expensetracker.domain.repository.category;


import com.expensetracker.domain.entity.category.Category;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * @author
 * @version 1.0
 */
public interface CategoryRepository extends JpaRepository<Category, UUID> {

    /**
     * Finds a paginated list of non-deleted categories owned by the given user.
     *
     * @param userId   the owning user's id
     * @param pageable paging and sorting information
     * @return the requested page of categories
     */
    Page<Category> findByUserIdAndDeletedFalse(UUID userId, Pageable pageable);

    /**
     * Finds all non-deleted categories owned by the given user, unpaginated, for export.
     *
     * @param userId the owning user's id
     * @return all matching categories
     */
    List<Category> findByUserIdAndDeletedFalse(UUID userId);

    /**
     * Finds a category by id, scoped to its owning user.
     *
     * @param id     the category id
     * @param userId the owning user's id
     * @return the matching category, if any
     */
    Optional<Category> findByIdAndUserId(UUID id, UUID userId);

    /**
     * Finds all categories (including soft-deleted) for the given user changed after the given instant,
     * for incremental sync.
     *
     * @param userId the owning user's id
     * @param since  the lower bound (exclusive) on last-updated time
     * @return matching categories
     */
    List<Category> findByUserIdAndUpdatedAtAfter(UUID userId, Instant since);
}
