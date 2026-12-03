package com.expensetracker.api.rest.group.dto;

import com.expensetracker.domain.entity.group.GroupMemberEntity;
import com.expensetracker.common.enums.group.GroupRole;
import java.time.Instant;
import java.util.UUID;

/**
 * Response DTO for group membership data returned to API consumers.
 */
public record GroupMemberResponse(UUID id, String email, GroupRole role, Instant createdAt) {

    /**
     * Builds a {@link GroupMemberResponse} from a {@link GroupMemberEntity} entity.
     *
     * @param member the source entity
     * @return the mapped response DTO
     */
    public static GroupMemberResponse from(GroupMemberEntity member) {
        return new GroupMemberResponse(member.getId(), member.getEmail(), member.getRole(), member.getCreatedAt());
    }
}
