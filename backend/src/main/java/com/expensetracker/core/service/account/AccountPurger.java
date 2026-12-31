package com.expensetracker.core.service.account;

import com.expensetracker.common.exception.AccountDeletionException;
import com.expensetracker.core.service.audit.AuditPrivacyOperations;
import com.expensetracker.core.service.audit.AuditService;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.entity.user.UserRole;
import com.expensetracker.domain.repository.ledger.LedgerEntryRepository;
import com.expensetracker.domain.repository.user.UserRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.DatabaseMetaData;
import java.sql.ResultSet;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.hibernate.Session;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Permanently removes one user's data in a single database transaction: either every step succeeds or nothing is
 * changed. Children are deleted first and the user row last. Shop ledger entries are never deleted by default: their
 * "entered by" is cleared so they cannot be traced back to the person.
 */
@Component
public class AccountPurger {

    private static final Logger log = LoggerFactory.getLogger(AccountPurger.class);

    public static final String LAST_SUPER_ADMIN_MESSAGE = "Create another super admin first.";

    /** What was removed, so the caller can send the confirmation email after the transaction has committed. */
    public record PurgeResult(String email, UUID anonymousId) {
    }

    @PersistenceContext
    private EntityManager em;

    private final UserRepository userRepository;
    private final LedgerEntryRepository ledgerRepository;
    private final AuditService auditService;
    private final AuditPrivacyOperations auditPrivacy;
    private final boolean deleteLedgerEntries;

    public AccountPurger(UserRepository userRepository,
                         LedgerEntryRepository ledgerRepository,
                         AuditService auditService,
                         AuditPrivacyOperations auditPrivacy,
                         @Value("${app.ledger.on-account-delete:ANONYMIZE}") String ledgerMode) {
        this.userRepository = userRepository;
        this.ledgerRepository = ledgerRepository;
        this.auditService = auditService;
        this.auditPrivacy = auditPrivacy;
        this.deleteLedgerEntries = "DELETE".equalsIgnoreCase(ledgerMode == null ? "" : ledgerMode.trim());
    }

    /**
     * One-way, repeatable stand-in for a user id: UUID derived from SHA-256 of the id. Used in the audit log so no
     * real id is kept after deletion.
     */
    public static UUID anonymousId(UUID userId) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(("account-deleted:" + userId).getBytes(StandardCharsets.UTF_8));
            return UUID.nameUUIDFromBytes(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 is not available", e);
        }
    }

    /**
     * Deletes everything that belongs to the user.
     *
     * @param userId      the account to delete
     * @param adminId     the super admin performing the deletion, or null when the user deletes their own account
     * @param adminDetail the admin's reason (stored in the audit entry), ignored for self-deletion
     * @param ip          the requester's IP for the admin audit entry, ignored for self-deletion
     * @return the old email address (for the confirmation email) and the anonymous id
     */
    @Transactional
    public PurgeResult purge(UUID userId, UUID adminId, String adminDetail, String ip) {
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new AccountDeletionException(HttpStatus.NOT_FOUND, "User not found"));

        if (em.createQuery("select count(u) from UserEntity u where u.parentAdminId=:id",Long.class)
                .setParameter("id",userId).getSingleResult()>0) {
            throw new AccountDeletionException(HttpStatus.CONFLICT,"This shop still has linked users.");
        }
        if (user.getRole() == UserRole.SUPER_ADMIN) {
            long otherEnabledSuperAdmins = userRepository.countByRoleAndEnabledTrue(UserRole.SUPER_ADMIN)
                    - (user.isEnabled() ? 1 : 0);
            if (otherEnabledSuperAdmins < 1) {
                throw new AccountDeletionException(HttpStatus.CONFLICT, LAST_SUPER_ADMIN_MESSAGE);
            }
        }
        // Fail before anything is touched if the configured ledger behaviour cannot work on this database.
        assertLedgerModeSupported();

        String email = user.getEmail();
        String reminderEmail = user.getReminderEmail();
        List<String> emails = new ArrayList<>();
        if (email != null) {
            emails.add(email.toLowerCase(Locale.ROOT));
        }
        if (reminderEmail != null && !reminderEmail.isBlank()) {
            emails.add(reminderEmail.trim().toLowerCase(Locale.ROOT));
        }
        UUID anon = anonymousId(userId);

        em.flush();

        // 1. Shop ledger: keep the money record, drop the link to the person (or delete, where the database allows it).
        if (deleteLedgerEntries) {
            em.createNativeQuery("DELETE FROM ledger_entries WHERE entered_by = :id")
                    .setParameter("id", userId).executeUpdate();
        } else {
            ledgerRepository.anonymiseEnteredBy(userId);
        }

        // 2. Groups: remove the user's own groups with all their members, and the user's memberships elsewhere.
        update("DELETE FROM GroupMemberEntity m WHERE m.groupId IN "
                + "(SELECT g.id FROM GroupEntity g WHERE g.ownerId = :id)", userId);
        update("DELETE FROM GroupEntity g WHERE g.ownerId = :id", userId);
        update("DELETE FROM GroupMemberEntity m WHERE m.userId = :id", userId);
        if (!emails.isEmpty()) {
            em.createQuery("DELETE FROM GroupMemberEntity m WHERE lower(m.email) IN :emails")
                    .setParameter("emails", emails).executeUpdate();
        }

        // 3. Legacy tables from the removed Accounts feature (no entities exist; they may not exist at all).
        deleteFromLegacyTable("transfers", userId);
        deleteFromLegacyTable("accounts", userId);

        // 4. Personal data.
        update("DELETE FROM TransactionEntity t WHERE t.userId = :id", userId);
        update("DELETE FROM CategoryEntity c WHERE c.userId = :id", userId);
        update("DELETE FROM DailyIncomeEntity i WHERE i.userId = :id OR i.shopId = :id", userId);
        update("DELETE FROM IncomeSourceEntity s WHERE s.userId = :id OR s.shopId = :id", userId);
        update("DELETE FROM ClosingCashEntity c WHERE c.shopId = :id", userId);
        update("DELETE FROM CollectionSourceEntity s WHERE s.userId = :id", userId);
        update("DELETE FROM DailyCollectionEntity d WHERE d.userId = :id", userId);
        update("DELETE FROM CapturedPaymentEntity c WHERE c.userId = :id", userId);
        update("DELETE FROM UserSettingsEntity s WHERE s.userId = :id", userId);
        update("DELETE FROM BudgetEntity b WHERE b.userId = :id", userId);
        update("DELETE FROM GoalEntity g WHERE g.userId = :id", userId);
        update("DELETE FROM PayeeNameEntity p WHERE p.userId = :id", userId);
        update("DELETE FROM NotificationEntity n WHERE n.userId = :id", userId);
        update("DELETE FROM AiMessageEntity a WHERE a.userId = :id", userId);
        update("DELETE FROM DeviceTokenEntity d WHERE d.userId = :id", userId);
        update("DELETE FROM ExpoPushTokenEntity e WHERE e.userId = :id", userId);
        if (!emails.isEmpty()) {
            em.createQuery("DELETE FROM OtpCodeEntity o WHERE lower(o.email) IN :emails")
                    .setParameter("emails", emails).executeUpdate();
        }

        // 5. Audit: scrub the identity from older rows, then the user row itself (reminder settings live on it).
        auditPrivacy.anonymiseUser(userId, anon);
        for (String table : java.util.List.of("khata_entries","khata_entry_revisions")) {
            for (String column : java.util.List.of("added_by","owner_admin_id")) {
                em.createNativeQuery("update "+table+" set "+column+"=?1 where "+column+"=?2")
                    .setParameter(1,anon).setParameter(2,userId).executeUpdate();
            }
        }
        em.createNativeQuery("update khata_entry_revisions set actor_id=?1 where actor_id=?2")
                .setParameter(1,anon).setParameter(2,userId).executeUpdate();
        update("DELETE FROM UserEntity u WHERE u.id = :id", userId);

        // 6. The one minimal record that the deletion happened. It holds no personal data.
        if (adminId == null) {
            auditService.record(anon, AuditPrivacyOperations.ACCOUNT_DELETED, anon, null, null);
        } else {
            auditService.record(adminId, "USER_DELETED", anon, adminDetail, ip);
        }

        em.flush();
        em.clear();
        return new PurgeResult(email, anon);
    }

    private void update(String jpql, UUID userId) {
        em.createQuery(jpql).setParameter("id", userId).executeUpdate();
    }

    private void deleteFromLegacyTable(String table, UUID userId) {
        boolean usable = em.unwrap(Session.class).doReturningWork(connection -> {
            DatabaseMetaData meta = connection.getMetaData();
            String schema = connection.getSchema();
            for (String name : new String[]{table, table.toUpperCase(Locale.ROOT)}) {
                try (ResultSet tables = meta.getTables(null, schema, name, new String[]{"TABLE"})) {
                    if (!tables.next()) {
                        continue;
                    }
                }
                for (String column : new String[]{"user_id", "USER_ID"}) {
                    try (ResultSet columns = meta.getColumns(null, schema, name, column)) {
                        if (columns.next()) {
                            return true;
                        }
                    }
                }
            }
            return false;
        });
        if (usable) {
            em.createNativeQuery("DELETE FROM " + table + " WHERE user_id = :id")
                    .setParameter("id", userId).executeUpdate();
        }
    }

    private void assertLedgerModeSupported() {
        if (!deleteLedgerEntries) {
            return;
        }
        boolean blocked = em.unwrap(Session.class).doReturningWork(connection -> {
            String product = connection.getMetaData().getDatabaseProductName();
            if (product == null || !product.toLowerCase(Locale.ROOT).contains("postgres")) {
                return false;
            }
            try (var statement = connection.createStatement();
                 var rs = statement.executeQuery(
                         "SELECT COUNT(*) FROM pg_trigger WHERE tgname = 'trg_ledger_entries_no_delete'")) {
                return rs.next() && rs.getLong(1) > 0;
            }
        });
        if (blocked) {
            log.error("LEDGER_ON_ACCOUNT_DELETE=DELETE cannot work: the ledger is protected from deletes by a database trigger");
            throw new AccountDeletionException(HttpStatus.INTERNAL_SERVER_ERROR,
                    "Account deletion is not available with the current ledger setting. Nothing was deleted.");
        }
    }
}
