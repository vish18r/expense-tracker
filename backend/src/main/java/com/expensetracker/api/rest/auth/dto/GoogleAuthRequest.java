package com.expensetracker.api.rest.auth.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * Request DTO carrying a Google ID token obtained by the client.
 */
public record GoogleAuthRequest(@NotBlank String idToken) {
}
