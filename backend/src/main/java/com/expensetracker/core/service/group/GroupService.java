package com.expensetracker.core.service.group;


import com.expensetracker.common.enums.group.GroupRole;
import com.expensetracker.domain.entity.group.GroupEntity;
import com.expensetracker.domain.entity.group.GroupMemberEntity;
import com.expensetracker.domain.repository.group.GroupMemberRepository;
import com.expensetracker.domain.repository.group.GroupRepository;
import com.expensetracker.api.rest.group.dto.CreateGroupRequest;
import com.expensetracker.api.rest.group.dto.GroupMemberResponse;
import com.expensetracker.api.rest.group.dto.GroupResponse;
import com.expensetracker.api.rest.group.dto.InviteMemberRequest;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.repository.user.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

/**
 * Service layer for shared group business logic: creating groups, inviting members by email,
 * assigning roles, and checking access on every operation.
 */
@Service
public class GroupService {

    private final GroupRepository groupRepository;
    private final GroupMemberRepository groupMemberRepository;
    private final UserRepository userRepository;

    /**
     * Creates the service with its repository dependencies.
     *
     * @param groupRepository       repository for persisted groups
     * @param groupMemberRepository repository for persisted group memberships
     * @param userRepository        repository for users, used to resolve invited emails
     */
    public GroupService(GroupRepository groupRepository, GroupMemberRepository groupMemberRepository,
                         UserRepository userRepository) {
        this.groupRepository = groupRepository;
        this.groupMemberRepository = groupMemberRepository;
        this.userRepository = userRepository;
    }

    /**
     * Creates a new group owned by the given user, who becomes its first member with the
     * {@link GroupRole#OWNER} role.
     *
     * @param ownerId the creating user's id
     * @param request the group fields
     * @return the created group
     */
    @Transactional
    public GroupResponse create(UUID ownerId, CreateGroupRequest request) {
        GroupEntity group = GroupEntity.builder().name(request.name()).ownerId(ownerId).build();
        groupRepository.save(group);

        UserEntity owner = userRepository.findById(ownerId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "UserEntity not found"));
        groupMemberRepository.save(GroupMemberEntity.builder().groupId(group.getId()).userId(ownerId).email(owner.getEmail()).role(GroupRole.OWNER).build());

        return GroupResponse.from(group);
    }

    /**
     * Fetches a group, provided the caller is one of its members.
     *
     * @param groupId  the group to fetch
     * @param callerId the requesting user's id
     * @return the matching group
     * @throws ResponseStatusException 404 if the group does not exist or the caller is not a member
     */
    public GroupResponse get(UUID groupId, UUID callerId) {
        requireMembership(groupId, callerId);
        return GroupResponse.from(findGroup(groupId));
    }

    /**
     * Lists a group's members, provided the caller is one of them.
     *
     * @param groupId  the group whose members to list
     * @param callerId the requesting user's id
     * @return the group's members
     * @throws ResponseStatusException 404 if the group does not exist or the caller is not a member
     */
    public List<GroupMemberResponse> listMembers(UUID groupId, UUID callerId) {
        requireMembership(groupId, callerId);
        return groupMemberRepository.findByGroupId(groupId).stream().map(GroupMemberResponse::from).toList();
    }

    /**
     * Invites an existing user into a group by email, assigning them a role. Only the group's
     * owner may invite members.
     *
     * @param groupId  the group to invite into
     * @param callerId the requesting user's id
     * @param request  the invited email and role
     * @return the created membership
     * @throws ResponseStatusException 404 if the group or invited user does not exist,
     *                                  403 if the caller is not the group's owner,
     *                                  400 if the email is already a member
     */
    @Transactional
    public GroupMemberResponse invite(UUID groupId, UUID callerId, InviteMemberRequest request) {
        requireRole(groupId, callerId, GroupRole.OWNER);

        UserEntity invitee = userRepository.findByEmailIgnoreCase(request.email())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "No account exists for that email yet"));

        if (groupMemberRepository.findByGroupIdAndUserId(groupId, invitee.getId()).isPresent()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "UserEntity is already a member");
        }

        GroupMemberEntity member = GroupMemberEntity.builder().groupId(groupId).userId(invitee.getId()).email(invitee.getEmail()).role(request.role()).build();
        groupMemberRepository.save(member);
        return GroupMemberResponse.from(member);
    }

    /**
     * Changes a member's role. Only the group's owner may change roles.
     *
     * @param groupId  the group the member belongs to
     * @param callerId the requesting user's id
     * @param memberId the membership to update
     * @param newRole  the new role
     * @return the updated membership
     * @throws ResponseStatusException 404 if the membership does not exist,
     *                                  403 if the caller is not the group's owner
     */
    @Transactional
    public GroupMemberResponse updateRole(UUID groupId, UUID callerId, UUID memberId, GroupRole newRole) {
        requireRole(groupId, callerId, GroupRole.OWNER);

        GroupMemberEntity member = groupMemberRepository.findByIdAndGroupId(memberId, groupId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Member not found"));

        member.setRole(newRole);
        groupMemberRepository.save(member);
        return GroupMemberResponse.from(member);
    }

    /**
     * Removes a member from a group. Only the group's owner may remove other members.
     *
     * @param groupId  the group the member belongs to
     * @param callerId the requesting user's id
     * @param memberId the membership to remove
     * @throws ResponseStatusException 404 if the membership does not exist,
     *                                  403 if the caller is not the group's owner
     */
    @Transactional
    public void removeMember(UUID groupId, UUID callerId, UUID memberId) {
        requireRole(groupId, callerId, GroupRole.OWNER);

        GroupMemberEntity member = groupMemberRepository.findByIdAndGroupId(memberId, groupId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Member not found"));

        groupMemberRepository.delete(member);
    }

    private GroupEntity findGroup(UUID groupId) {
        return groupRepository.findById(groupId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "GroupEntity not found"));
    }

    private GroupMemberEntity requireMembership(UUID groupId, UUID callerId) {
        findGroup(groupId);
        return groupMemberRepository.findByGroupIdAndUserId(groupId, callerId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "GroupEntity not found"));
    }

    private void requireRole(UUID groupId, UUID callerId, GroupRole minRole) {
        GroupMemberEntity membership = requireMembership(groupId, callerId);
        if (minRole == GroupRole.OWNER && membership.getRole() != GroupRole.OWNER) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the group owner can do this");
        }
    }
}
