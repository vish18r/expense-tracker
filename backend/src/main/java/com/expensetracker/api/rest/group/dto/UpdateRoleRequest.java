package com.expensetracker.api.rest.group.dto;

import com.expensetracker.common.enums.group.GroupRole;
import jakarta.validation.constraints.NotNull;

/**
 * Request DTO for changing a group member's role.
 */
public record UpdateRoleRequest(@NotNull GroupRole role) {
}
