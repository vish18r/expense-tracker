package com.expensetracker.group.dto;

import com.expensetracker.group.GroupMember;
import com.expensetracker.group.GroupRole;

import java.time.Instant;
import java.util.UUID;

/**
 * Response DTO for group membership data returned to API consumers.
 */
public record GroupMemberResponse(UUID id, String email, GroupRole role, Instant createdAt) {

    /**
     * Builds a {@link GroupMemberResponse} from a {@link GroupMember} entity.
     *
     * @param member the source entity
     * @return the mapped response DTO
     */
    public static GroupMemberResponse from(GroupMember member) {
        return new GroupMemberResponse(member.getId(), member.getEmail(), member.getRole(), member.getCreatedAt());
    }
}
