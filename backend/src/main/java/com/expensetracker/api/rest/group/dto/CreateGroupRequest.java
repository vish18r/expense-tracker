package com.expensetracker.api.rest.group.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * Request DTO for creating a new group.
 */
public record CreateGroupRequest(@NotBlank String name) {
}
