package com.expensetracker.api.rest.user.dto;

import com.expensetracker.domain.entity.user.UserEntity;
import java.time.Instant;
import java.util.UUID;

/**
 * Response DTO for the authenticated user's profile data.
 */
public record UserResponse(
        UUID id, String email, String firstName, String lastName, String phoneNumber,
        Instant createdAt, boolean verified, String role, boolean mustChangePassword, String shopName
) {

    /**
     * Builds a {@link UserResponse} from a {@link UserEntity} entity.
     *
     * @param user the source entity
     * @return the mapped response DTO
     */
    public static UserResponse from(UserEntity user) {
        return new UserResponse(
                user.getId(), user.getEmail(), user.getFirstName(), user.getLastName(),
                user.getPhoneNumber(), user.getCreatedAt(), user.isVerified(),
                user.getRole().name(), user.isMustChangePassword(), user.getShopName()
        );
    }
}
