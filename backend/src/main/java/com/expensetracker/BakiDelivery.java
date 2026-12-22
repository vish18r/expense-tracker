package com.expensetracker;

import java.util.UUID;
import java.time.Instant;
import java.sql.Timestamp;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.support.TransactionTemplate;
import com.expensetracker.domain.repository.user.UserRepository;

/** Claim one due message per transaction. SMTP never runs in the ledger transaction. */
@Component
@RequiredArgsConstructor
public class BakiDelivery {
    private final BakiDatabase database;
    private final ShopMail mail;
    private final UserRepository users;
    private final TransactionTemplate transactions;

    @Scheduled(initialDelayString="${baki.delivery.delay:30000}",fixedDelayString="${baki.delivery.delay:30000}")
    public void deliver() {
        var db=database.db;
        var ids=db.queryForList("select id from khata_outbox where sent_at is null and next_attempt<=current_timestamp order by next_attempt limit 25",UUID.class);
        for (UUID id:ids) transactions.executeWithoutResult(tx->{
            var batch=db.queryForList("select * from khata_outbox where id=? and sent_at is null and next_attempt<=current_timestamp for update",id);
            if (batch.isEmpty()) return;
            var row=batch.get(0);
            boolean sent=false;
            try {
                var user=users.findById((UUID)row.get("user_id")).orElseThrow();
                sent=mail.sendBaki(user,(String)row.get("body"),id);
            } catch (RuntimeException ignored) {
                // Never include SMTP errors or recipient details in logs.
            }
            if (sent) db.update("update khata_outbox set sent_at=current_timestamp where id=?",id);
            else {
                long wait=60L << Math.min(8,(Integer)row.get("attempts"));
                db.update("update khata_outbox set attempts=attempts+1,next_attempt=? where id=?",Timestamp.from(Instant.now().plusSeconds(wait)),id);
            }
        });
    }
}