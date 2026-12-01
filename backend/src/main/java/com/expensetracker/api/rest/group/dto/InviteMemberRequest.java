package com.expensetracker.api.rest.group.dto;

import com.expensetracker.common.enums.group.GroupRole;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/**
 * Request DTO for inviting an existing user into a group by email, with a role.
 */
public record InviteMemberRequest(
        @NotBlank @Email String email,
        @NotNull GroupRole role
) {
}
