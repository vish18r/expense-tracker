package com.expensetracker.core.service.audit;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.time.Instant;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * The only code allowed to change or remove existing audit rows, and only for privacy reasons: scrubbing a deleted
 * account's identity from older rows, and removing the minimal "account deleted" records after their retention
 * period. The normal audit repository stays append-only.
 */
@Component
public class AuditPrivacyOperations {

    public static final String ACCOUNT_DELETED = "ACCOUNT_DELETED";

    @PersistenceContext
    private EntityManager em;

    /**
     * Replaces the user's id in every existing audit row with an anonymous id, and clears the details and IP
     * address of the rows the user performed themselves.
     *
     * @param userId      the account being deleted
     * @param anonymousId the one-way replacement id
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void anonymiseUser(UUID userId, UUID anonymousId) {
        em.createNativeQuery("UPDATE audit_log SET actor_id = :anon, detail = NULL, ip_address = NULL "
                        + "WHERE actor_id = :id")
                .setParameter("anon", anonymousId)
                .setParameter("id", userId)
                .executeUpdate();
        em.createNativeQuery("UPDATE audit_log SET target_id = :anon, detail = NULL WHERE target_id = :id")
                .setParameter("anon", anonymousId)
                .setParameter("id", userId)
                .executeUpdate();
    }

    /**
     * Deletes the minimal account-deleted records older than the cutoff.
     *
     * @param cutoff rows occurring before this instant are removed
     * @return how many rows were removed
     */
    @Transactional
    public int deleteAccountDeletedRecordsBefore(Instant cutoff) {
        return em.createNativeQuery("DELETE FROM audit_log WHERE action = :action AND occurred_at < :cutoff")
                .setParameter("action", ACCOUNT_DELETED)
                .setParameter("cutoff", cutoff)
                .executeUpdate();
    }
}
