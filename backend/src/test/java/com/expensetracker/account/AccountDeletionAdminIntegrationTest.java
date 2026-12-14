package com.expensetracker.account;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.expensetracker.common.exception.AccountDeletionException;
import com.expensetracker.core.service.account.AccountPurger;
import com.expensetracker.core.service.mail.MailService;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.entity.user.UserRole;
import com.expensetracker.domain.repository.user.UserRepository;
import com.expensetracker.support.AccountDataSeeder;
import com.expensetracker.support.RoleUserFactory;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** Super admin deleting users, and the "last super admin" protection. Own database so the counts are exact. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = "spring.datasource.url=jdbc:h2:mem:accountdeleteadmin;DB_CLOSE_DELAY=-1")
class AccountDeletionAdminIntegrationTest {

    private static final String PASSWORD = "Admin-Password-123";

    @Autowired
    private MockMvc mvc;

    @Autowired
    private RoleUserFactory users;

    @Autowired
    private AccountDataSeeder seeder;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private AccountPurger purger;

    @Autowired
    private JdbcTemplate jdbc;

    @MockBean
    private MailService mailService;

    @BeforeEach
    void clean() {
        userRepository.deleteAll();
        Mockito.reset(mailService);
    }

    private UserEntity make(UserRole role) {
        return users.create(role.name().toLowerCase() + "-" + UUID.randomUUID() + "@example.test", null, role,
                PASSWORD, false);
    }

    private ResultActions adminDelete(UserEntity caller, UUID target, String password, String reason) throws Exception {
        String body = "{\"password\":" + (password == null ? "null" : "\"" + password + "\"")
                + ",\"reason\":" + (reason == null ? "null" : "\"" + reason + "\"") + "}";
        return mvc.perform(delete("/api/admin/users/" + target).header("Authorization", users.bearer(caller))
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private long count(String sql, Object... args) {
        Long value = jdbc.queryForObject(sql, Long.class, args);
        return value == null ? 0 : value;
    }

    @Test
    void superAdminDeletesAStaffUserWithPasswordAndReason() throws Exception {
        UserEntity admin = make(UserRole.SUPER_ADMIN);
        UserEntity staff = make(UserRole.STAFF);
        seeder.seed(staff);

        adminDelete(admin, staff.getId(), PASSWORD, "Left the shop").andExpect(status().isOk());

        assertFalse(userRepository.findById(staff.getId()).isPresent());
        assertTrue(userRepository.findById(admin.getId()).isPresent());
        assertEquals(0, count("SELECT COUNT(*) FROM transactions WHERE user_id = ?", staff.getId()));
        assertEquals(0, count("SELECT COUNT(*) FROM accounts WHERE user_id = ?", staff.getId()));
        // Ledger entry kept, no longer tied to the person.
        assertEquals(1, count("SELECT COUNT(*) FROM ledger_entries WHERE entered_by IS NULL AND payer_name = 'ASHA'"));
        assertEquals(0, count("SELECT COUNT(*) FROM ledger_entries WHERE entered_by = ?", staff.getId()));

        UUID anon = AccountPurger.anonymousId(staff.getId());
        assertEquals(1, count("SELECT COUNT(*) FROM audit_log WHERE action = 'USER_DELETED' AND actor_id = ? "
                + "AND target_id = ? AND detail = 'Left the shop'", admin.getId(), anon));
        assertEquals(0, count("SELECT COUNT(*) FROM audit_log WHERE target_id = ? OR actor_id = ?",
                staff.getId(), staff.getId()));
        verify(mailService, times(1)).sendAccountDeletedEmail(staff.getEmail());
    }

    @Test
    void adminDeleteNeedsTheAdminPasswordAndAReason() throws Exception {
        UserEntity admin = make(UserRole.SUPER_ADMIN);
        UserEntity staff = make(UserRole.STAFF);
        seeder.seed(staff);

        adminDelete(admin, staff.getId(), "Wrong-Password-1", "reason").andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value("Wrong password"));
        adminDelete(admin, staff.getId(), PASSWORD, "").andExpect(status().isBadRequest());
        adminDelete(admin, staff.getId(), PASSWORD, null).andExpect(status().isBadRequest());
        adminDelete(admin, staff.getId(), null, "reason").andExpect(status().isBadRequest());

        assertTrue(userRepository.findById(staff.getId()).isPresent());
        assertEquals(1, count("SELECT COUNT(*) FROM transactions WHERE user_id = ?", staff.getId()));
        verify(mailService, never()).sendAccountDeletedEmail(any());
    }

    @Test
    void adminCannotDeleteTheirOwnAccountThroughTheAdminEndpoint() throws Exception {
        UserEntity admin = make(UserRole.SUPER_ADMIN);
        make(UserRole.SUPER_ADMIN);

        adminDelete(admin, admin.getId(), PASSWORD, "testing").andExpect(status().isBadRequest());

        assertTrue(userRepository.findById(admin.getId()).isPresent());
    }

    @Test
    void unknownUserIsNotFound() throws Exception {
        UserEntity admin = make(UserRole.SUPER_ADMIN);

        adminDelete(admin, UUID.randomUUID(), PASSWORD, "cleanup").andExpect(status().isNotFound());
    }

    @Test
    void staffAndNormalUsersGetForbiddenOnTheAdminDeleteEndpoint() throws Exception {
        UserEntity admin = make(UserRole.SUPER_ADMIN);
        UserEntity staff = make(UserRole.STAFF);
        UserEntity member = make(UserRole.USER);
        seeder.seed(member);

        adminDelete(staff, member.getId(), PASSWORD, "no").andExpect(status().isForbidden());
        adminDelete(member, staff.getId(), PASSWORD, "no").andExpect(status().isForbidden());

        assertTrue(userRepository.findById(member.getId()).isPresent());
        assertTrue(userRepository.findById(staff.getId()).isPresent());
        assertTrue(userRepository.findById(admin.getId()).isPresent());
        verify(mailService, never()).sendAccountDeletedEmail(any());
    }

    @Test
    void theLastSuperAdminCannotBeDeleted() throws Exception {
        UserEntity onlyAdmin = make(UserRole.SUPER_ADMIN);
        seeder.seed(onlyAdmin);

        mvc.perform(delete("/api/me").header("Authorization", users.bearer(onlyAdmin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"" + PASSWORD + "\",\"confirm\":\"DELETE\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("Create another super admin first."));

        AccountDeletionException direct = assertThrows(AccountDeletionException.class,
                () -> purger.purge(onlyAdmin.getId(), null, null, null));
        assertEquals("Create another super admin first.", direct.getMessage());

        assertTrue(userRepository.findById(onlyAdmin.getId()).isPresent());
        assertEquals(1, count("SELECT COUNT(*) FROM transactions WHERE user_id = ?", onlyAdmin.getId()));
    }

    @Test
    void aSuperAdminCanDeleteTheirOwnAccountOnceAnotherEnabledOneExists() throws Exception {
        UserEntity first = make(UserRole.SUPER_ADMIN);
        UserEntity second = make(UserRole.SUPER_ADMIN);

        mvc.perform(delete("/api/me").header("Authorization", users.bearer(first))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"" + PASSWORD + "\",\"confirm\":\"DELETE\"}"))
                .andExpect(status().isOk());

        assertFalse(userRepository.findById(first.getId()).isPresent());
        assertTrue(userRepository.findById(second.getId()).isPresent());
    }

    @Test
    void aDisabledSuperAdminDoesNotCountAsAnotherSuperAdmin() throws Exception {
        UserEntity active = make(UserRole.SUPER_ADMIN);
        UserEntity disabled = make(UserRole.SUPER_ADMIN);
        disabled.setEnabled(false);
        userRepository.save(disabled);

        mvc.perform(delete("/api/me").header("Authorization", users.bearer(active))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"" + PASSWORD + "\",\"confirm\":\"DELETE\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("Create another super admin first."));
    }
}
