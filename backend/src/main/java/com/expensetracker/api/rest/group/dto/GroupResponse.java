package com.expensetracker.api.rest.group.dto;

import com.expensetracker.domain.entity.group.GroupEntity;
import java.time.Instant;
import java.util.UUID;

/**
 * Response DTO for group data returned to API consumers.
 */
public record GroupResponse(UUID id, String name, UUID ownerId, Instant createdAt) {

    /**
     * Builds a {@link GroupResponse} from a {@link GroupEntity} entity.
     *
     * @param group the source entity
     * @return the mapped response DTO
     */
    public static GroupResponse from(GroupEntity group) {
        return new GroupResponse(group.getId(), group.getName(), group.getOwnerId(), group.getCreatedAt());
    }
}
