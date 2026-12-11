package com.expensetracker.api.rest.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Request DTO carrying a Google ID token obtained by the client.
 */
public record GoogleAuthRequest(@NotBlank @Size(max = 4096) String idToken) {
}
