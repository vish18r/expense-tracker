package com.expensetracker.core.service.audit;

import java.time.Duration;
import java.time.Instant;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Removes the minimal "account deleted" audit records once they are older than 90 days. */
@Component
public class AuditRetentionJob {

    static final Duration RETENTION = Duration.ofDays(90);

    private final AuditPrivacyOperations auditPrivacy;

    public AuditRetentionJob(AuditPrivacyOperations auditPrivacy) {
        this.auditPrivacy = auditPrivacy;
    }

    @Scheduled(cron = "0 45 3 * * *", zone = "Asia/Kolkata")
    public int purge() {
        return auditPrivacy.deleteAccountDeletedRecordsBefore(Instant.now().minus(RETENTION));
    }
}
