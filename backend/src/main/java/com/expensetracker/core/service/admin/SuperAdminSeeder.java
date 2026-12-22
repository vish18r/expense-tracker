package com.expensetracker.core.service.admin;

import com.expensetracker.PromoteExistingAdmin;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;
import com.expensetracker.common.util.PasswordRules;
import com.expensetracker.core.service.audit.AuditService;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.entity.user.UserRole;
import com.expensetracker.domain.repository.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Creates the first super admin at startup from SUPERADMIN_EMAIL, SUPERADMIN_PHONE and SUPERADMIN_PASSWORD,
 * but only when no SUPER_ADMIN exists and all three are set. The account is flagged to change its password at
 * first login. The values are never logged or stored anywhere except as the account itself (password BCrypt-hashed).
 */
@Component
public class SuperAdminSeeder implements ApplicationRunner {

    private static final Logger logger = LoggerFactory.getLogger(SuperAdminSeeder.class);

    private final UserRepository userRepository;
    private final AuditService auditService;
    private final JdbcTemplate jdbc;
    private final boolean promoteExisting;
    private final String email;
    private final String phone;
    private final String password;
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    public SuperAdminSeeder(UserRepository userRepository,
                            AuditService auditService, JdbcTemplate jdbc,
                            @Value("${SUPERADMIN_PROMOTE_EXISTING:false}") boolean promoteExisting,
                            @Value("${app.superadmin.email:}") String email,
                            @Value("${app.superadmin.phone:}") String phone,
                            @Value("${app.superadmin.password:}") String password) {
        this.userRepository = userRepository;
        this.auditService = auditService;
        this.jdbc = jdbc;
        this.promoteExisting = promoteExisting;
        this.email = email == null ? "" : email.trim();
        this.phone = phone == null ? "" : phone.trim();
        this.password = password == null ? "" : password;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (!promoteExisting) {
            seed();
            return;
        }
        // Never fall back to account creation when promotion was requested.
        if (userRepository.existsByRole(UserRole.SUPER_ADMIN)) {
            logger.info("Promotion skipped. A super admin already exists.");
            return;
        }
        String outcome = jdbc.execute((ConnectionCallback<String>) connection ->
                PromoteExistingAdmin.apply(connection, phone, email, password));
        logger.info("Existing account promotion: {}", outcome);
    }

    /**
     * @return true if a super admin was created by this call
     */
    @Transactional
    public boolean seed() {
        if (userRepository.existsByRole(UserRole.SUPER_ADMIN)) {
            return false;
        }
        if (email.isEmpty() || phone.isEmpty() || password.isEmpty()) {
            logger.warn("No super admin exists and no account was created: set SUPERADMIN_EMAIL, SUPERADMIN_PHONE "
                    + "and SUPERADMIN_PASSWORD (all three) to create one at startup.");
            return false;
        }
        if (!PasswordRules.isValid(password)) {
            logger.warn("Super admin was not created: SUPERADMIN_PASSWORD must be at least 8 characters with "
                    + "letters and numbers.");
            return false;
        }
        if (userRepository.findByEmailIgnoreCase(email).isPresent() || userRepository.findByPhoneNumber(phone).isPresent()) {
            logger.warn("Super admin was not created: an existing account already uses that email or phone number.");
            return false;
        }
        UserEntity admin = UserEntity.builder()
                .email(email.toLowerCase())
                .phoneNumber(phone)
                .firstName("Super")
                .lastName("Admin")
                .role(UserRole.SUPER_ADMIN)
                .enabled(true)
                .mustChangePassword(true)
                .build();
        admin.setVerified(true);
        admin.setPasswordHash(passwordEncoder.encode(password));
        userRepository.save(admin);
        auditService.record(null, "SUPERADMIN_SEEDED", admin.getId(), "created from environment variables", null);
        logger.info("Super admin account created; it must change its password at first login.");
        return true;
    }
}
