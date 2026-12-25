package com.expensetracker.domain.entity.user;

import jakarta.persistence.Column;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.ToString;

/**
 * @author
 * @version 1.0
 */
@Entity
@Table(name = "users", indexes = {
        @Index(name = "idx_users_phone_number", columnList = "phoneNumber")
})
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@ToString(exclude = "passwordHash")
@EqualsAndHashCode
public class UserEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, unique = true)
    private String email;

    private String phoneNumber;

    private String firstName;

    private String lastName;

    @com.fasterxml.jackson.annotation.JsonIgnore
    private String passwordHash;

    @Builder.Default
    @Column(nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    @Column(nullable = false)
    private boolean verified;

    @Column(nullable = false, columnDefinition = "boolean default false")
    private boolean emailReminder;

    @Column(nullable=false, columnDefinition="boolean default false")
    private boolean shareShopTotal;

    @Builder.Default
    private String reminderTime = "18:00";

    private String reminderEmail;

    @Column(nullable = false, columnDefinition = "boolean default false")
    private boolean reminderEmailVerified;

    /** Access level; self-registered and pre-existing users are USER, collection staff are created as STAFF by a super admin. */
    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private UserRole role = UserRole.ADMIN;

    private UUID parentAdminId;
    private UUID createdBy;
    private String shopName;
    private Instant tempPasswordExpiresAt;
    private Instant disabledAt;
    private Instant lastLoginAt;

    /** Base64 JPEG/PNG profile photo, null when the user has none. */
    @Column(name = "avatar_data", length = 8500000)
    private String avatarData;

    @Column(name = "avatar_updated_at")
    private Instant avatarUpdatedAt;

    public String getAvatarData() { return avatarData; }
    public void setAvatarData(String avatarData) { this.avatarData = avatarData; }
    public Instant getAvatarUpdatedAt() { return avatarUpdatedAt; }
    public void setAvatarUpdatedAt(Instant avatarUpdatedAt) { this.avatarUpdatedAt = avatarUpdatedAt; }
    @Column(nullable=false, columnDefinition="integer default 0")
    private int sessionVersion;
    public void revokeSessions() { sessionVersion++; }

    /** True until the user sets their own password (admin-created accounts and the seeded super admin). */
    @Column(nullable = false, columnDefinition = "boolean default false")
    private boolean mustChangePassword;

    @Column(nullable = false, columnDefinition = "integer default 0")
    private int failedLoginAttempts;

    /** While in the future, logins are refused (lockout after repeated wrong passwords). */
    private Instant lockedUntil;

    /** A disabled account cannot log in and its existing tokens stop working. */
    @Builder.Default
    @Column(nullable = false, columnDefinition = "boolean default true")
    private boolean enabled = true;
}
