package com.expensetracker.api.rest.ai.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record AiChatRequest(@NotBlank @Size(max = 500) String message) {
}
