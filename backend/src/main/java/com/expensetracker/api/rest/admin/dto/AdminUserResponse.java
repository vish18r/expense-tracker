package com.expensetracker.api.rest.admin.dto;

import com.expensetracker.domain.entity.user.UserEntity;
import java.time.Instant;
import java.util.UUID;

/** A user as the super admin sees them. Never includes the password hash. */
public record AdminUserResponse(
        UUID id, String name, String email, String phone, String role, boolean enabled,
        boolean mustChangePassword, Instant lockedUntil, Instant createdAt,
        String firstName, String lastName, String shopName, boolean verified, Instant lastLoginAt
) {
    public static AdminUserResponse from(UserEntity u) {
        String name = ((u.getFirstName() == null ? "" : u.getFirstName()) + " "
                + (u.getLastName() == null ? "" : u.getLastName())).trim();
        return new AdminUserResponse(u.getId(), name, u.getEmail(), u.getPhoneNumber(), u.getRole().name(),
                u.isEnabled(), u.isMustChangePassword(), u.getLockedUntil(), u.getCreatedAt(),
                u.getFirstName(), u.getLastName(), u.getShopName(), u.isVerified(), u.getLastLoginAt());
    }
}
