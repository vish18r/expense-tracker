package com.expensetracker.core.service.admin;

import com.expensetracker.api.rest.admin.dto.AdminUserResponse;
import com.expensetracker.api.rest.admin.dto.CreateStaffRequest;
import com.expensetracker.common.util.PasswordRules;
import com.expensetracker.core.service.audit.AuditService;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.entity.user.UserRole;
import com.expensetracker.domain.repository.user.UserRepository;
import com.expensetracker.api.rest.admin.dto.EditAccountRequest;
import jakarta.persistence.criteria.Predicate;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Locale;
import java.util.Objects;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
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
    public Page<AdminUserResponse> list(Pageable pageable, String query, UserRole role, String status, LocalDate created) {
        String term = query.trim().toLowerCase(Locale.ROOT);
        if (term.length() > 120) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        Instant now = Instant.now();
        Specification<UserEntity> filter = (root, criteria, cb) -> {
            var where = new ArrayList<Predicate>();
            if (!term.isEmpty()) {
                var name = cb.concat(cb.concat(cb.coalesce(root.<String>get("firstName"), ""), " "),
                        cb.coalesce(root.<String>get("lastName"), ""));
                where.add(cb.or(cb.gt(cb.locate(cb.lower(name), term), 0),
                        cb.gt(cb.locate(cb.lower(root.get("email")), term), 0),
                        cb.gt(cb.locate(root.get("phoneNumber"), term), 0),
                        cb.gt(cb.locate(cb.lower(root.get("shopName")), term), 0)));
            }
            if (role != null) where.add(cb.equal(root.get("role"), role));
            if (created != null) {
                var zone = ZoneId.of("Asia/Kolkata");
                where.add(cb.greaterThanOrEqualTo(root.get("createdAt"), created.atStartOfDay(zone).toInstant()));
                where.add(cb.lessThan(root.get("createdAt"), created.plusDays(1).atStartOfDay(zone).toInstant()));
            }
            var enabled = cb.isTrue(root.get("enabled"));
            var unlocked = cb.or(cb.isNull(root.get("lockedUntil")), cb.lessThanOrEqualTo(root.get("lockedUntil"), now));
            switch (status) {
                case "" -> {}
                case "disabled" -> where.add(cb.isFalse(root.get("enabled")));
                case "locked" -> where.add(cb.and(enabled, cb.greaterThan(root.get("lockedUntil"), now)));
                case "pending", "active" -> where.add(cb.and(enabled, unlocked, cb.equal(root.get("verified"), status.equals("active"))));
                default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown account status");
            }
            return cb.and(where.toArray(Predicate[]::new));
        };
        var sorted = PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(),
                Sort.by(Sort.Direction.DESC, "createdAt", "id"));
        return userRepository.findAll(filter, sorted).map(AdminUserResponse::from);
    }

    @Transactional
    public AdminUserResponse edit(UUID actor, UUID id, EditAccountRequest input, String ip) {
        UserEntity user = find(id);
        if (user.getRole() == UserRole.SUPER_ADMIN)
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Manage this account from Profile");
        String phone = Objects.toString(input.phone(), "").trim();
        if (!phone.equals(Objects.toString(user.getPhoneNumber(), ""))) {
            if (!phone.matches("[0-9]{10}"))
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter a 10-digit mobile number");
            if (userRepository.findByPhoneNumber(phone).isPresent())
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Mobile number already in use");
            user.setPhoneNumber(phone);
            user.revokeSessions();
        }
        user.setFirstName(input.firstName().trim());
        user.setLastName(Objects.toString(input.lastName(), "").trim());
        user.setShopName(Objects.toString(input.shopName(), "").trim());
        auditService.record(actor, "USER_UPDATED", id, null, ip);
        return AdminUserResponse.from(userRepository.save(user));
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
