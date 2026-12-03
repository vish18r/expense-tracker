package com.expensetracker.domain.repository.group;


import com.expensetracker.domain.entity.group.GroupMemberEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * @author
 * @version 1.0
 */
public interface GroupMemberRepository extends JpaRepository<GroupMemberEntity, UUID> {

    /**
     * Finds a user's membership in a group, if any.
     *
     * @param groupId the group id
     * @param userId  the user id
     * @return the matching membership, if any
     */
    Optional<GroupMemberEntity> findByGroupIdAndUserId(UUID groupId, UUID userId);

    /**
     * Lists all members of a group.
     *
     * @param groupId the group id
     * @return the group's memberships
     */
    List<GroupMemberEntity> findByGroupId(UUID groupId);

    /**
     * Finds a specific membership by id, scoped to its group.
     *
     * @param id      the membership id
     * @param groupId the group id
     * @return the matching membership, if any
     */
    Optional<GroupMemberEntity> findByIdAndGroupId(UUID id, UUID groupId);
}
