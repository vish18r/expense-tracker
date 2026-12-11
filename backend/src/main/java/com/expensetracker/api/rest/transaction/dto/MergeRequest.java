package com.expensetracker.api.rest.transaction.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

public record MergeRequest(
        @NotNull UUID keepId,
        @NotEmpty @Size(max = 100) List<@NotNull UUID> removeIds
) {
}
