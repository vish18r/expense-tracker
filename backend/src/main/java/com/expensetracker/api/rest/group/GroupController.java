package com.expensetracker.api.rest.group;


import com.expensetracker.core.service.group.GroupService;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import com.expensetracker.api.rest.group.dto.CreateGroupRequest;
import com.expensetracker.api.rest.group.dto.GroupMemberResponse;
import com.expensetracker.api.rest.group.dto.GroupResponse;
import com.expensetracker.api.rest.group.dto.InviteMemberRequest;
import com.expensetracker.api.rest.group.dto.UpdateRoleRequest;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/**
 * REST controller for shared groups: creation, membership listing, invitations, and role
 * management. Handles HTTP requests and delegates all business logic to {@link GroupService}.
 */
@RestController
@RequestMapping("/api/groups")
public class GroupController {

    private static final Logger logger = LoggerFactory.getLogger(GroupController.class);

    private final GroupService groupService;
    private final CurrentUserResolver currentUserResolver;

    /**
     * Creates the controller with its service dependencies.
     *
     * @param groupService        service handling group business logic
     * @param currentUserResolver resolver used to identify the authenticated user
     */
    public GroupController(GroupService groupService, CurrentUserResolver currentUserResolver) {
        this.groupService = groupService;
        this.currentUserResolver = currentUserResolver;
    }

    /**
     * Creates a new group owned by the authenticated user.
     *
     * @param request        the group fields
     * @param authentication the request's authentication
     * @return 201 with the created {@link GroupResponse}
     */
    @PostMapping(produces = MediaType.APPLICATION_JSON_VALUE,
            consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<GroupResponse> create(@Valid @RequestBody CreateGroupRequest request,
                                                 Authentication authentication) {
        logger.info("--Inside create method--");

        UUID callerId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.status(HttpStatus.CREATED).body(groupService.create(callerId, request));
    }

    /**
     * Fetches a group, provided the caller is one of its members.
     *
     * @param id             the group id
     * @param authentication the request's authentication
     * @return the matching {@link GroupResponse}
     */
    @GetMapping(path = "/{id}",
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<GroupResponse> get(@PathVariable UUID id, Authentication authentication) {
        logger.info("--Inside get method--");

        UUID callerId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.status(HttpStatus.OK).body(groupService.get(id, callerId));
    }

    /**
     * Lists a group's members, provided the caller is one of them.
     *
     * @param id             the group id
     * @param authentication the request's authentication
     * @return the group's members
     */
    @GetMapping(path = "/{id}/members",
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<List<GroupMemberResponse>> listMembers(@PathVariable UUID id,
                                                                  Authentication authentication) {
        logger.info("--Inside listMembers method--");

        UUID callerId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.status(HttpStatus.OK).body(groupService.listMembers(id, callerId));
    }

    /**
     * Invites an existing user into the group by email, assigning them a role. Owner-only.
     *
     * @param id             the group id
     * @param request        the invited email and role
     * @param authentication the request's authentication
     * @return 201 with the created {@link GroupMemberResponse}
     */
    @PostMapping(path = "/{id}/invite",
            produces = MediaType.APPLICATION_JSON_VALUE,
            consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<GroupMemberResponse> invite(@PathVariable UUID id,
                                                       @Valid @RequestBody InviteMemberRequest request,
                                                       Authentication authentication) {
        logger.info("--Inside invite method--");

        UUID callerId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.status(HttpStatus.CREATED).body(groupService.invite(id, callerId, request));
    }

    /**
     * Changes a member's role. Owner-only.
     *
     * @param id             the group id
     * @param memberId       the membership to update
     * @param request        the new role
     * @param authentication the request's authentication
     * @return the updated {@link GroupMemberResponse}
     */
    @PutMapping(path = "/{id}/members/{memberId}",
            produces = MediaType.APPLICATION_JSON_VALUE,
            consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<GroupMemberResponse> updateRole(@PathVariable UUID id,
                                                           @PathVariable UUID memberId,
                                                           @Valid @RequestBody UpdateRoleRequest request,
                                                           Authentication authentication) {
        logger.info("--Inside updateRole method--");

        UUID callerId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.status(HttpStatus.OK).body(groupService.updateRole(id, callerId, memberId, request.role()));
    }

    /**
     * Removes a member from the group. Owner-only.
     *
     * @param id             the group id
     * @param memberId       the membership to remove
     * @param authentication the request's authentication
     * @return 204 on success
     */
    @DeleteMapping(path = "/{id}/members/{memberId}")
    public ResponseEntity<Void> removeMember(@PathVariable UUID id, @PathVariable UUID memberId,
                                              Authentication authentication) {
        logger.info("--Inside removeMember method--");

        UUID callerId = currentUserResolver.resolve(authentication).getId();
        groupService.removeMember(id, callerId, memberId);
        return ResponseEntity.noContent().build();
    }
}
