package com.expensetracker.api.rest.push.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Request DTO for registering an Expo push token. Format is checked by ExpoPushTokenService. */
public record RegisterExpoTokenRequest(@NotBlank @Size(max = 255) String token) {
}
