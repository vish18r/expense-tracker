package com.expensetracker.core.service.category;


import com.expensetracker.domain.entity.category.CategoryEntity;
import com.expensetracker.domain.repository.category.CategoryRepository;
import com.expensetracker.api.rest.category.dto.CategoryRequest;
import com.expensetracker.api.rest.category.dto.CategoryResponse;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

/**
 * Service layer for category business logic, scoped to the authenticated user.
 */
@Service
public class CategoryService {

    private final CategoryRepository categoryRepository;

    /**
     * Creates the service with its repository dependency.
     *
     * @param categoryRepository repository for persisted categories
     */
    public CategoryService(CategoryRepository categoryRepository) {
        this.categoryRepository = categoryRepository;
    }

    /**
     * Lists categories owned by the given user.
     *
     * @param userId   the owning user's id
     * @param pageable paging information
     * @return a page of {@link CategoryResponse}
     */
    public Page<CategoryResponse> list(UUID userId, Pageable pageable) {
        return categoryRepository.findByUserIdAndDeletedFalse(userId, pageable).map(CategoryResponse::from);
    }

    /**
     * Creates a new category owned by the given user.
     *
     * @param userId  the owning user's id
     * @param request the category fields
     * @return the created category
     */
    public CategoryResponse create(UUID userId, CategoryRequest request) {
        CategoryEntity category = new CategoryEntity(userId, request.name(), request.type());
        categoryRepository.save(category);
        return CategoryResponse.from(category);
    }

    /**
     * Updates an existing category owned by the given user.
     *
     * @param userId      the owning user's id
     * @param categoryId  the category to update
     * @param request     the new category fields
     * @return the updated category
     * @throws ResponseStatusException 404 if no such category exists for this user
     */
    public CategoryResponse update(UUID userId, UUID categoryId, CategoryRequest request) {
        CategoryEntity category = findOwned(userId, categoryId);
        category.setName(request.name());
        category.setType(request.type());
        categoryRepository.save(category);
        return CategoryResponse.from(category);
    }

    /**
     * Deletes a category owned by the given user.
     *
     * @param userId     the owning user's id
     * @param categoryId the category to delete
     * @throws ResponseStatusException 404 if no such category exists for this user
     */
    public void delete(UUID userId, UUID categoryId) {
        CategoryEntity category = findOwned(userId, categoryId);
        category.markDeleted();
        categoryRepository.save(category);
    }

    /**
     * Fetches a single category owned by the given user.
     *
     * @param userId     the owning user's id
     * @param categoryId the category to fetch
     * @return the matching category
     * @throws ResponseStatusException 404 if no such category exists for this user
     */
    public CategoryResponse get(UUID userId, UUID categoryId) {
        return CategoryResponse.from(findOwned(userId, categoryId));
    }

    private CategoryEntity findOwned(UUID userId, UUID categoryId) {
        return categoryRepository.findByIdAndUserId(categoryId, userId)
                .filter(c -> !c.isDeleted())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "CategoryEntity not found"));
    }
}
