package com.expensetracker.api.rest.auth.dto;

/**
 * Response DTO carrying an issued JWT.
 */
public record TokenResponse(String token) {
}
