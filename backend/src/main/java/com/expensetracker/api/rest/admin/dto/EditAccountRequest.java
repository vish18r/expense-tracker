package com.expensetracker.api.rest.admin.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record EditAccountRequest(
        @NotBlank @Size(max=80) String firstName,
        @Size(max=80) String lastName,
        @Size(max=120) String shopName,
        @Size(max=24) String phone) {}
