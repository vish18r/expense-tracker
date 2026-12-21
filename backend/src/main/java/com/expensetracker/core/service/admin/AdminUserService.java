package com.expensetracker.core.service.admin;

import com.expensetracker.api.rest.admin.dto.AdminUserResponse;
import com.expensetracker.api.rest.admin.dto.CreateStaffRequest;
import com.expensetracker.common.util.PasswordRules;
import com.expensetracker.core.service.audit.AuditService;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.entity.user.UserRole;
import com.expensetracker.domain.repository.user.UserRepository;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** Super-admin account management. Each action and its audit record commit together. */
@Service
public class AdminUserService {

    private final UserRepository userRepository;
    private final AuditService auditService;
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    public AdminUserService(UserRepository userRepository, AuditService auditService) {
        this.userRepository = userRepository;
        this.auditService = auditService;
    }

    @Transactional
    public AdminUserResponse createStaff(UUID actorId, CreateStaffRequest request, String ip) {
        requireValidPassword(request.temporaryPassword());
        String email = request.email().trim().toLowerCase();
        String phone = request.phone().trim();
        if (userRepository.findByEmailIgnoreCase(email).isPresent()
                || userRepository.findByPhoneNumber(phone).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "An account with that email or phone already exists");
        }
        String[] parts = request.name().trim().split("\\s+", 2);
        UserEntity user = UserEntity.builder()
                .email(email)
                .phoneNumber(phone)
                .firstName(parts[0])
                .lastName(parts.length > 1 ? parts[1] : "")
                .role(UserRole.STAFF)
                .enabled(true)
                .mustChangePassword(true)
                .build();
        user.setVerified(true);
        user.setPasswordHash(passwordEncoder.encode(request.temporaryPassword()));
        userRepository.save(user);
        auditService.record(actorId, "USER_CREATED", user.getId(), "role STAFF", ip);
        return AdminUserResponse.from(user);
    }

    @Transactional(readOnly = true)
    public Page<AdminUserResponse> list(Pageable pageable) {
        return userRepository.findAll(pageable).map(AdminUserResponse::from);
    }

    @Transactional
    public AdminUserResponse setEnabled(UUID actorId, UUID userId, boolean enabled, String ip) {
        UserEntity user = find(userId);
        if (!enabled && user.getRole() == UserRole.SUPER_ADMIN && user.isEnabled()
                && userRepository.countByRoleAndEnabledTrue(UserRole.SUPER_ADMIN) <= 1) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The last super admin cannot be disabled");
        }
        user.setEnabled(enabled);
        if (!enabled) user.revokeSessions();
        userRepository.save(user);
        auditService.record(actorId, enabled ? "USER_ENABLED" : "USER_DISABLED", user.getId(), null, ip);
        return AdminUserResponse.from(user);
    }

    @Transactional
    public AdminUserResponse resetPassword(UUID actorId, UUID userId, String temporaryPassword, String ip) {
        requireValidPassword(temporaryPassword);
        UserEntity user = find(userId);
        if (user.getRole() != UserRole.STAFF)
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        user.setPasswordHash(passwordEncoder.encode(temporaryPassword));
        user.setMustChangePassword(true);
        user.revokeSessions();
        user.setFailedLoginAttempts(0);
        user.setLockedUntil(null);
        userRepository.save(user);
        auditService.record(actorId, "PASSWORD_RESET", user.getId(), null, ip);
        return AdminUserResponse.from(user);
    }

    private UserEntity find(UUID userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
    }

    private static void requireValidPassword(String password) {
        if (!PasswordRules.isValid(password)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, PasswordRules.MESSAGE);
        }
    }
}
