package com.expensetracker.auth.dto;

/**
 * Response DTO carrying an issued JWT.
 */
public record TokenResponse(String token) {
}
