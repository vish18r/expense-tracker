package com.expensetracker.group;


import com.expensetracker.api.rest.group.GroupController;
import com.expensetracker.common.enums.group.GroupRole;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.expensetracker.api.rest.group.dto.CreateGroupRequest;
import com.expensetracker.api.rest.group.dto.InviteMemberRequest;
import com.expensetracker.api.rest.group.dto.UpdateRoleRequest;
import com.expensetracker.support.TestUserFactory;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Integration tests for {@link GroupController} covering group creation, invitations, and
 * owner-only role/removal permission enforcement.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class GroupPermissionIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private TestUserFactory testUserFactory;

    private final ObjectMapper objectMapper = new ObjectMapper();

    /**
     * Verifies that the owner can create a group, invite an existing user as a viewer, and that
     * both can read the group, while only the owner can change roles or remove members.
     */
    @Test
    void ownerCanManageGroupMembersButViewerCannot() throws Exception {
        String ownerToken = testUserFactory.createUserAndToken("group-owner@example.com");
        String viewerToken = testUserFactory.createUserAndToken("group-viewer@example.com");

        String groupResponse = mockMvc.perform(post("/api/groups")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(new CreateGroupRequest("Household"))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String groupId = objectMapper.readTree(groupResponse).get("id").asText();

        String memberResponse = mockMvc.perform(post("/api/groups/" + groupId + "/invite")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(
                                new InviteMemberRequest("group-viewer@example.com", GroupRole.VIEWER))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.role").value("VIEWER"))
                .andReturn().getResponse().getContentAsString();
        String memberId = objectMapper.readTree(memberResponse).get("id").asText();

        // Both owner and viewer can read the group.
        mockMvc.perform(get("/api/groups/" + groupId).header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/groups/" + groupId).header("Authorization", "Bearer " + viewerToken))
                .andExpect(status().isOk());

        // Viewer cannot invite others.
        String outsiderToken = testUserFactory.createUserAndToken("group-outsider@example.com");
        mockMvc.perform(post("/api/groups/" + groupId + "/invite")
                        .header("Authorization", "Bearer " + viewerToken)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(
                                new InviteMemberRequest("group-outsider@example.com", GroupRole.EDITOR))))
                .andExpect(status().isForbidden());

        // Viewer cannot change roles.
        mockMvc.perform(put("/api/groups/" + groupId + "/members/" + memberId)
                        .header("Authorization", "Bearer " + viewerToken)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(new UpdateRoleRequest(GroupRole.OWNER))))
                .andExpect(status().isForbidden());

        // Owner can change the viewer's role to editor.
        mockMvc.perform(put("/api/groups/" + groupId + "/members/" + memberId)
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(new UpdateRoleRequest(GroupRole.EDITOR))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("EDITOR"));

        // A non-member cannot read the group.
        mockMvc.perform(get("/api/groups/" + groupId).header("Authorization", "Bearer " + outsiderToken))
                .andExpect(status().isNotFound());

        // Owner can remove the member.
        mockMvc.perform(delete("/api/groups/" + groupId + "/members/" + memberId)
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isNoContent());
    }

    /**
     * Verifies that inviting an email with no existing account is rejected with 404.
     */
    @Test
    void invitingUnknownEmailFails() throws Exception {
        String ownerToken = testUserFactory.createUserAndToken("group-owner2@example.com");

        String groupResponse = mockMvc.perform(post("/api/groups")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(new CreateGroupRequest("Trip"))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String groupId = objectMapper.readTree(groupResponse).get("id").asText();

        mockMvc.perform(post("/api/groups/" + groupId + "/invite")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(
                                new InviteMemberRequest("no-such-user@example.com", GroupRole.VIEWER))))
                .andExpect(status().isNotFound());
    }
}
