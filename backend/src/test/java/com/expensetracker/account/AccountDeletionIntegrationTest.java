package com.expensetracker.account;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.expensetracker.core.service.account.AccountPurger;
import com.expensetracker.core.service.audit.AuditPrivacyOperations;
import com.expensetracker.core.service.audit.AuditRetentionJob;
import com.expensetracker.core.service.audit.AuditService;
import com.expensetracker.core.service.mail.MailService;
import com.expensetracker.domain.entity.audit.AuditLogEntity;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.entity.user.UserRole;
import com.expensetracker.domain.repository.user.UserRepository;
import com.expensetracker.support.AccountDataSeeder;
import com.expensetracker.support.RoleUserFactory;
import jakarta.persistence.EntityManager;
import jakarta.persistence.EntityManagerFactory;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.metamodel.EntityType;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** Delete account: the whole purge, the refusals, the rollback, the token rules and the retention job. Fake data only. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = "spring.datasource.url=jdbc:h2:mem:accountdelete;DB_CLOSE_DELAY=-1")
class AccountDeletionIntegrationTest {

    private static final String PASSWORD = "Right-Password-123";
    private static final Set<String> USER_COLUMNS = Set.of("userId", "ownerId", "enteredBy", "actorId", "targetId");

    private record Ref(String entity, String attribute) {
    }

    @Autowired
    private MockMvc mvc;

    @Autowired
    private RoleUserFactory users;

    @Autowired
    private AccountDataSeeder seeder;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private AuditRetentionJob retentionJob;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private EntityManagerFactory emf;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @PersistenceContext
    private EntityManager em;

    @SpyBean
    private AuditService auditService;

    @MockBean
    private MailService mailService;

    @BeforeEach
    void reset() {
        Mockito.reset(auditService, mailService);
    }

    private UserEntity newUser() {
        return users.create("del-" + UUID.randomUUID() + "@example.test", null, UserRole.USER, PASSWORD, false);
    }

    private ResultActions deleteMe(UserEntity user, String password, String confirm) throws Exception {
        String body = "{\"currentPassword\":" + (password == null ? "null" : "\"" + password + "\"")
                + ",\"confirm\":" + (confirm == null ? "null" : "\"" + confirm + "\"") + "}";
        return mvc.perform(delete("/api/me").header("Authorization", users.bearer(user))
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private List<Ref> userReferences() {
        List<Ref> refs = new ArrayList<>();
        for (EntityType<?> type : emf.getMetamodel().getEntities()) {
            if (type.getJavaType() == UserEntity.class) {
                continue;
            }
            for (String attribute : USER_COLUMNS) {
                try {
                    type.getAttribute(attribute);
                    refs.add(new Ref(type.getName(), attribute));
                } catch (IllegalArgumentException notThere) {
                    // this entity does not reference users through that attribute
                }
            }
        }
        return refs;
    }

    private long count(Ref ref, UUID userId) {
        return em.createQuery("SELECT COUNT(e) FROM " + ref.entity() + " e WHERE e." + ref.attribute() + " = :id",
                Long.class).setParameter("id", userId).getSingleResult();
    }

    private long countAll(String entity) {
        return em.createQuery("SELECT COUNT(e) FROM " + entity + " e", Long.class).getSingleResult();
    }

    private long countSql(String sql, Object... args) {
        Long value = jdbc.queryForObject(sql, Long.class, args);
        return value == null ? 0 : value;
    }

    private void assertEverythingPresent(UserEntity user) {
        for (Ref ref : userReferences()) {
            assertTrue(count(ref, user.getId()) > 0,
                    ref.entity() + "." + ref.attribute() + " has no seeded row: seed it in AccountDataSeeder");
        }
        assertEquals(1, countSql("SELECT COUNT(*) FROM otp_codes WHERE lower(email) = ?", user.getEmail().toLowerCase()));
        assertEquals(1, countSql("SELECT COUNT(*) FROM accounts WHERE user_id = ?", user.getId()));
        assertEquals(1, countSql("SELECT COUNT(*) FROM transfers WHERE user_id = ?", user.getId()));
        assertTrue(userRepository.findById(user.getId()).isPresent());
    }

    @Test
    void deletesEveryRowOfTheUserAndLeavesOtherUsersAlone() throws Exception {
        UserEntity user = newUser();
        UserEntity bystander = newUser();
        seeder.seed(user);
        seeder.seed(bystander);
        assertEverythingPresent(user);
        long ledgerRowsBefore = countAll("LedgerEntryEntity");

        deleteMe(user, PASSWORD, "DELETE").andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("Your account and data were deleted."));

        for (Ref ref : userReferences()) {
            assertEquals(0, count(ref, user.getId()), ref.entity() + "." + ref.attribute() + " still references the user");
        }
        assertFalse(userRepository.findById(user.getId()).isPresent());
        assertEquals(0, countSql("SELECT COUNT(*) FROM otp_codes WHERE lower(email) = ?", user.getEmail().toLowerCase()));
        assertEquals(0, countSql("SELECT COUNT(*) FROM group_members WHERE lower(email) = ?", user.getEmail().toLowerCase()));
        assertEquals(0, countSql("SELECT COUNT(*) FROM accounts WHERE user_id = ?", user.getId()));
        assertEquals(0, countSql("SELECT COUNT(*) FROM transfers WHERE user_id = ?", user.getId()));

        // Ledger entries are kept and only lose the link to the person.
        assertEquals(ledgerRowsBefore, countAll("LedgerEntryEntity"));
        assertEquals(1, countSql("SELECT COUNT(*) FROM ledger_entries WHERE entered_by IS NULL AND payer_name = 'ASHA'"));

        // The other user is untouched.
        assertEverythingPresent(bystander);

        // One minimal audit record, and no real id anywhere in the audit log.
        UUID anon = AccountPurger.anonymousId(user.getId());
        assertEquals(1, countSql("SELECT COUNT(*) FROM audit_log WHERE action = 'ACCOUNT_DELETED' AND actor_id = ? "
                + "AND target_id = ? AND detail IS NULL AND ip_address IS NULL", anon, anon));
        assertEquals(0, countSql("SELECT COUNT(*) FROM audit_log WHERE actor_id = ? OR target_id = ?",
                user.getId(), user.getId()));
        assertEquals(0, countSql("SELECT COUNT(*) FROM audit_log WHERE target_id = ? AND detail IS NOT NULL", anon));

        verify(mailService, times(1)).sendAccountDeletedEmail(user.getEmail());
    }

    @Test
    void wrongPasswordDeletesNothingAndSaysSoInTheBody() throws Exception {
        UserEntity user = newUser();
        seeder.seed(user);

        deleteMe(user, "Not-The-Password-1", "DELETE").andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value("Wrong password"));

        assertEverythingPresent(user);
        verify(mailService, never()).sendAccountDeletedEmail(any());
    }

    @Test
    void wrongOrMissingConfirmTextDeletesNothing() throws Exception {
        UserEntity user = newUser();
        seeder.seed(user);

        deleteMe(user, PASSWORD, "delete").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Type DELETE to confirm."));
        deleteMe(user, PASSWORD, "REMOVE").andExpect(status().isBadRequest());
        deleteMe(user, PASSWORD, null).andExpect(status().isBadRequest());
        deleteMe(user, null, "DELETE").andExpect(status().isBadRequest());

        assertEverythingPresent(user);
        verify(mailService, never()).sendAccountDeletedEmail(any());
    }

    @Test
    void aFailureHalfwayRollsEverythingBack() throws Exception {
        UserEntity user = newUser();
        seeder.seed(user);
        // The audit record is written after the data has been deleted, so failing there proves the earlier deletes roll back.
        doThrow(new IllegalStateException("forced failure")).when(auditService)
                .record(any(), eq("ACCOUNT_DELETED"), any(), any(), any());

        deleteMe(user, PASSWORD, "DELETE").andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.message")
                        .value("We couldn't delete your account. Nothing was deleted. Please try again."));

        Mockito.reset(auditService);
        assertEverythingPresent(user);
        verify(mailService, never()).sendAccountDeletedEmail(any());
        // The audit scrub is part of the same transaction, so the original rows are intact too.
        assertEquals(1, countSql("SELECT COUNT(*) FROM audit_log WHERE actor_id = ? AND action = 'LOGIN_FAILED'", user.getId()));
    }

    @Test
    void theOldTokenGets401EvenAfterTheEmailIsRegisteredAgain() throws Exception {
        UserEntity user = newUser();
        String oldToken = users.bearer(user);
        mvc.perform(get("/api/auth/me").header("Authorization", oldToken)).andExpect(status().isOk());

        deleteMe(user, PASSWORD, "DELETE").andExpect(status().isOk());

        mvc.perform(get("/api/auth/me").header("Authorization", oldToken)).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").exists());
        mvc.perform(get("/api/transactions").header("Authorization", oldToken)).andExpect(status().isUnauthorized());

        // Someone registers the same email later: the old token must not open the new account.
        Thread.sleep(1100);
        UserEntity again = users.create(user.getEmail(), null, UserRole.USER, PASSWORD, false);
        mvc.perform(get("/api/auth/me").header("Authorization", oldToken)).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/auth/me").header("Authorization", users.bearer(again))).andExpect(status().isOk());
    }

    @Test
    void aUserCanOnlyDeleteTheirOwnAccount() throws Exception {
        UserEntity attacker = newUser();
        UserEntity victim = newUser();
        seeder.seed(victim);

        // The endpoint has no id: it can only ever act on the caller. The admin endpoint is closed to normal users.
        mvc.perform(delete("/api/admin/users/" + victim.getId()).header("Authorization", users.bearer(attacker))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"password\":\"" + PASSWORD + "\",\"reason\":\"no\"}"))
                .andExpect(status().isForbidden());
        deleteMe(attacker, PASSWORD, "DELETE").andExpect(status().isOk());

        assertEverythingPresent(victim);
        assertFalse(userRepository.findById(attacker.getId()).isPresent());
    }

    @Test
    void theFourthAttemptWithinAnHourIsRateLimited() throws Exception {
        UserEntity user = newUser();
        seeder.seed(user);

        for (int attempt = 0; attempt < 3; attempt++) {
            deleteMe(user, "Wrong-Password-" + attempt, "DELETE").andExpect(status().isForbidden());
        }
        // Even the right password is refused once the limit is used up.
        deleteMe(user, PASSWORD, "DELETE").andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.message").exists());

        assertEverythingPresent(user);
    }

    @Test
    void anAccountWithoutAPasswordIsToldToSetOneFirst() throws Exception {
        UserEntity user = users.create("nopass-" + UUID.randomUUID() + "@example.test", null, UserRole.USER, null, false);

        deleteMe(user, PASSWORD, "DELETE").andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value(
                        "This account has no password yet. Use Forgot password to set one, then try again."));

        assertTrue(userRepository.findById(user.getId()).isPresent());
    }

    @Test
    void theRetentionJobRemovesOnlyOldAccountDeletedRecords() {
        UUID oldOne = UUID.randomUUID();
        UUID recent = UUID.randomUUID();
        UUID otherAction = UUID.randomUUID();
        new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
            em.persist(AuditLogEntity.builder().actorId(oldOne).targetId(oldOne)
                    .action(AuditPrivacyOperations.ACCOUNT_DELETED)
                    .occurredAt(Instant.now().minus(100, ChronoUnit.DAYS)).build());
            em.persist(AuditLogEntity.builder().actorId(recent).targetId(recent)
                    .action(AuditPrivacyOperations.ACCOUNT_DELETED)
                    .occurredAt(Instant.now().minus(10, ChronoUnit.DAYS)).build());
            em.persist(AuditLogEntity.builder().actorId(otherAction).action("USER_DISABLED")
                    .occurredAt(Instant.now().minus(200, ChronoUnit.DAYS)).build());
        });

        retentionJob.purge();

        assertEquals(0, countSql("SELECT COUNT(*) FROM audit_log WHERE actor_id = ?", oldOne));
        assertEquals(1, countSql("SELECT COUNT(*) FROM audit_log WHERE actor_id = ?", recent));
        assertEquals(1, countSql("SELECT COUNT(*) FROM audit_log WHERE actor_id = ?", otherAction));
    }

    @Test
    void theDeletionPageIsPublic() throws Exception {
        mvc.perform(get("/delete-account")).andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.TEXT_HTML))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("Danger zone")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("mailto:")));
    }
}
