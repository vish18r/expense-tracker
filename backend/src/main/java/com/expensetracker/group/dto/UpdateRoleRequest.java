package com.expensetracker.group.dto;

import com.expensetracker.group.GroupRole;
import jakarta.validation.constraints.NotNull;

/**
 * Request DTO for changing a group member's role.
 */
public record UpdateRoleRequest(@NotNull GroupRole role) {
}
