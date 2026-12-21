package com.expensetracker.api.rest.category.dto;

import com.expensetracker.domain.entity.category.CategoryEntity;
import java.time.Instant;
import java.util.UUID;

/**
 * Response DTO for category data returned to API consumers.
 */
public record CategoryResponse(UUID id, String name, String type, Instant createdAt, Instant updatedAt, String icon, String color) {

    /**
     * Builds a {@link CategoryResponse} from a {@link CategoryEntity} entity.
     *
     * @param category the source entity
     * @return the mapped response DTO
     */
    public static CategoryResponse from(CategoryEntity category) {
        return new CategoryResponse(
                category.getId(), category.getName(), category.getType(),
                category.getCreatedAt(), category.getUpdatedAt(), category.getIcon(), category.getColor()
        );
    }
}
