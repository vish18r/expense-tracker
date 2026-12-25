package com.expensetracker.api.rest.profile.dto;

import jakarta.validation.constraints.NotBlank;

public record AvatarRequest(@NotBlank String image) {
}
