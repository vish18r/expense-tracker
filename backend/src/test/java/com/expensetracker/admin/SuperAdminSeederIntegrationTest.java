package com.expensetracker.admin;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.expensetracker.core.service.admin.SuperAdminSeeder;
import com.expensetracker.core.service.audit.AuditService;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.entity.user.UserRole;
import com.expensetracker.domain.repository.user.UserRepository;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;

/**
 * The super admin seed only runs when no SUPER_ADMIN exists AND all three values are present. The values used
 * here are obviously fake and built inside the test; the app context itself starts with none set.
 */
@SpringBootTest
@ActiveProfiles("test")
@TestPropertySource(properties = "spring.datasource.url=jdbc:h2:mem:seedtest;DB_CLOSE_DELAY=-1")
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class SuperAdminSeederIntegrationTest {

    private static final String FAKE_EMAIL = "seed-fake@example.test";
    private static final String FAKE_PHONE = "0000000001";
    private static final String FAKE_PASSWORD = "Fake-Seed-Password-1";

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private AuditService auditService;

    @Autowired
    private org.springframework.jdbc.core.JdbcTemplate jdbc;

    private SuperAdminSeeder seeder(String email, String phone, String password) {
        return new SuperAdminSeeder(userRepository, auditService, jdbc, false, email, phone, password);
    }

    @Test
    @Order(1)
    void nothingIsCreatedWhenTheContextStartsWithoutTheVariables() {
        // The test context sets no SUPERADMIN_* values, so the startup runner created nobody.
        assertFalse(userRepository.existsByRole(UserRole.SUPER_ADMIN));
    }

    @Test
    @Order(2)
    void nothingIsCreatedWhenAnyOfTheThreeValuesIsMissing() {
        assertFalse(seeder("", FAKE_PHONE, FAKE_PASSWORD).seed());
        assertFalse(seeder(FAKE_EMAIL, "", FAKE_PASSWORD).seed());
        assertFalse(seeder(FAKE_EMAIL, FAKE_PHONE, "").seed());
        assertFalse(seeder(null, null, null).seed());
        assertFalse(userRepository.existsByRole(UserRole.SUPER_ADMIN));
    }

    @Test
    @Order(3)
    void aWeakPasswordDoesNotCreateTheAccount() {
        assertFalse(seeder(FAKE_EMAIL, FAKE_PHONE, "weak").seed());
        assertFalse(userRepository.existsByRole(UserRole.SUPER_ADMIN));
    }

    @Test
    @Order(3)
    @org.springframework.transaction.annotation.Transactional
    void promotionOnlyMatchesAnExistingVerifiedOwner() {
        String phone = "9000000001";
        var promoter = new SuperAdminSeeder(userRepository, auditService, jdbc, true,
                FAKE_EMAIL.toUpperCase(java.util.Locale.ROOT), phone, FAKE_PASSWORD);
        long count = userRepository.count();
        promoter.run(null);
        assertEquals(count, userRepository.count());
        var owner = UserEntity.builder().firstName("Test").lastName("Owner").email(FAKE_EMAIL)
                .phoneNumber(phone).role(UserRole.ADMIN).enabled(true).build();
        owner.setVerified(true);
        owner.setPasswordHash(new BCryptPasswordEncoder(4).encode(FAKE_PASSWORD));
        userRepository.saveAndFlush(owner);
        new SuperAdminSeeder(userRepository, auditService, jdbc, true, FAKE_EMAIL, FAKE_PHONE, FAKE_PASSWORD).run(null);
        assertFalse(userRepository.existsByRole(UserRole.SUPER_ADMIN));
        promoter.run(null);
        promoter.run(null);
        assertEquals(1, userRepository.countByRoleAndEnabledTrue(UserRole.SUPER_ADMIN));
        assertEquals(1, jdbc.queryForObject("select session_version from users where id=? and must_change_password", Integer.class, owner.getId()));
    }

    @Test
    @Order(4)
    void withAllThreeValuesTheSuperAdminIsCreatedOnceAndMustChangeThePassword() {
        assertTrue(seeder(FAKE_EMAIL, FAKE_PHONE, FAKE_PASSWORD).seed());

        UserEntity admin = userRepository.findByEmailIgnoreCase(FAKE_EMAIL).orElseThrow();
        assertEquals(UserRole.SUPER_ADMIN, admin.getRole());
        assertTrue(admin.isMustChangePassword());
        assertTrue(admin.isEnabled());
        assertTrue(admin.isVerified());
        assertFalse(admin.getPasswordHash().contains(FAKE_PASSWORD), "the password must be stored hashed");
        assertTrue(new BCryptPasswordEncoder().matches(FAKE_PASSWORD, admin.getPasswordHash()));

        // A second run (or a restart) creates nothing more.
        assertFalse(seeder(FAKE_EMAIL, FAKE_PHONE, FAKE_PASSWORD).seed());
        assertEquals(1, userRepository.countByRoleAndEnabledTrue(UserRole.SUPER_ADMIN));
    }
}
