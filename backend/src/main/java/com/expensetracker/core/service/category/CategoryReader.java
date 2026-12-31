package com.expensetracker.core.service.category;

import com.expensetracker.domain.repository.category.CategoryRepository;
import com.expensetracker.api.rest.category.dto.CategoryResponse;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import java.util.List;
import java.util.UUID;

@Service
public class CategoryReader {
    private final CategoryRepository repository;

    public CategoryReader(CategoryRepository repository) {
        this.repository = repository;
    }

    @Cacheable(cacheNames = "categories", key = "#p0")
    public List<CategoryResponse> listAllForUser(UUID userId) {
        return repository.findByUserIdAndDeletedFalse(userId).stream()
                .map(CategoryResponse::from).toList();
    }
}
