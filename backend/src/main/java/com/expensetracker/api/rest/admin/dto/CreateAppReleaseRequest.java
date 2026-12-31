package com.expensetracker.api.rest.admin.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Body for announcing a new app version to all users (in-app and push). */
public record CreateAppReleaseRequest(
        @NotBlank @Size(max = 64) String version,
        @NotBlank @Size(max = 200) String title,
        @NotBlank @Size(max = 500) String body) {
}
