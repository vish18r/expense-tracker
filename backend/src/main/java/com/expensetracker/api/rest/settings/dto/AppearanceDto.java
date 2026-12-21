package com.expensetracker.api.rest.settings.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;

/** Theme choice. themeMode is LIGHT, DARK or SYSTEM. updatedAt decides which copy wins. */
public record AppearanceDto(
        @NotNull @Pattern(regexp = "LIGHT|DARK|SYSTEM") String themeMode,
        @NotNull Instant updatedAt,
        @Pattern(regexp="A|B") String palette, Boolean reduceAnimations) {
    public AppearanceDto(String themeMode, Instant updatedAt) {
        this(themeMode,updatedAt,"A",false);
    }
}
