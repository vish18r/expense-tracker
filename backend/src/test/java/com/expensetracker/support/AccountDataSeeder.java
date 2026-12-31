package com.expensetracker.support;

import com.expensetracker.common.enums.group.GroupRole;
import com.expensetracker.domain.entity.ai.AiMessageEntity;
import com.expensetracker.domain.entity.audit.AuditLogEntity;
import com.expensetracker.domain.entity.auth.OtpCodeEntity;
import com.expensetracker.domain.entity.budget.BudgetEntity;
import com.expensetracker.domain.entity.captured.CapturedPaymentEntity;
import com.expensetracker.domain.entity.collection.DailyCollectionEntity;
import com.expensetracker.domain.entity.settings.UserSettingsEntity;
import com.expensetracker.domain.entity.category.CategoryEntity;
import com.expensetracker.domain.entity.goal.GoalEntity;
import com.expensetracker.domain.entity.group.GroupEntity;
import com.expensetracker.domain.entity.group.GroupMemberEntity;
import com.expensetracker.domain.entity.ledger.LedgerDirection;
import com.expensetracker.domain.entity.ledger.LedgerEntryEntity;
import com.expensetracker.domain.entity.ledger.LedgerEventType;
import com.expensetracker.domain.entity.ledger.LedgerSource;
import com.expensetracker.domain.entity.notification.NotificationEntity;
import com.expensetracker.domain.entity.payee.PayeeNameEntity;
import com.expensetracker.domain.entity.push.DeviceTokenEntity;
import com.expensetracker.domain.entity.push.ExpoPushTokenEntity;
import com.expensetracker.domain.entity.transaction.TransactionEntity;
import com.expensetracker.domain.entity.user.UserEntity;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** Creates one row for a user in every table that holds user data (fake data only), including the legacy tables. */
@Component
public class AccountDataSeeder {

    private static final AtomicLong ENTRY_NUMBERS = new AtomicLong(5_000_000);

    @PersistenceContext
    private EntityManager em;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @Autowired
    private JdbcTemplate jdbc;

    public void seed(UserEntity user) {
        UUID id = user.getId();
        jdbc.update("insert into khata_entry_revisions (id,actor_id,entry_id,owner_admin_id,added_by,client_id,revision,amount_paise,party_name,item_name,occurred_at,created_at,updated_at,reason,action,changed_at) values (?,?,?,?,?,?,0,100,'Party','Item',current_timestamp,current_timestamp,current_timestamp,'Correction','EDIT',current_timestamp)",
            UUID.randomUUID(),id,UUID.randomUUID(),id,id,UUID.randomUUID());
        jdbc.execute("CREATE TABLE IF NOT EXISTS accounts (id UUID PRIMARY KEY, user_id UUID NOT NULL, name VARCHAR(50))");
        jdbc.execute("CREATE TABLE IF NOT EXISTS transfers (id UUID PRIMARY KEY, user_id UUID NOT NULL, "
                + "from_account_id UUID, to_account_id UUID)");
        UUID accountId = UUID.randomUUID();
        jdbc.update("INSERT INTO accounts (id, user_id, name) VALUES (?, ?, 'Wallet')", accountId, id);
        jdbc.update("INSERT INTO transfers (id, user_id, from_account_id, to_account_id) VALUES (?, ?, ?, ?)",
                UUID.randomUUID(), id, accountId, accountId);

        new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
            CategoryEntity category = CategoryEntity.builder().userId(id).name("Food").type("expense").build();
            em.persist(category);
            em.persist(TransactionEntity.builder().userId(id).categoryId(category.getId()).type("expense")
                    .amount(new BigDecimal("12.50")).note("lunch").payment("UPI")
                    .transactionDate(LocalDate.now()).receiptData("c2Vj").receiptMimeType("image/png").build());
            em.persist(BudgetEntity.builder().userId(id).category("Food").monthlyLimit(new BigDecimal("500")).build());
            em.persist(GoalEntity.builder().userId(id).name("Trip").icon("flag")
                    .targetAmount(new BigDecimal("1000")).build());
            em.persist(PayeeNameEntity.builder().userId(id).rawKey("shop").raw("SHOP").displayName("Shop").build());
            em.persist(NotificationEntity.builder().userId(id).type(NotificationEntity.Type.ALERT)
                    .title("t").body("b").dedupKey("seed-" + UUID.randomUUID()).build());
            em.persist(AiMessageEntity.builder().userId(id).role(AiMessageEntity.Role.USER).content("hello").build());
            em.persist(DeviceTokenEntity.builder().userId(id).token("tok-" + UUID.randomUUID()).build());
            em.persist(ExpoPushTokenEntity.builder().userId(id).token("ExponentPushToken[" + UUID.randomUUID() + "]").build());
            em.persist(OtpCodeEntity.builder().email(user.getEmail()).codeHash("hash")
                    .expiresAt(Instant.now().plusSeconds(300)).build());

            GroupEntity own = GroupEntity.builder().name("Mine").ownerId(id).build();
            em.persist(own);
            em.persist(GroupMemberEntity.builder().groupId(own.getId()).userId(id).email(user.getEmail())
                    .role(GroupRole.OWNER).build());
            em.persist(GroupMemberEntity.builder().groupId(own.getId()).userId(UUID.randomUUID())
                    .email("friend-" + UUID.randomUUID() + "@example.test").role(GroupRole.VIEWER).build());
            GroupEntity others = GroupEntity.builder().name("Theirs").ownerId(UUID.randomUUID()).build();
            em.persist(others);
            em.persist(GroupMemberEntity.builder().groupId(others.getId()).userId(id).email(user.getEmail())
                    .role(GroupRole.EDITOR).build());

            em.persist(LedgerEntryEntity.builder().entryNumber(ENTRY_NUMBERS.incrementAndGet())
                    .occurredAt(Instant.now()).payerName("ASHA").amount(new BigDecimal("20.00"))
                    .direction(LedgerDirection.CREDIT).eventType(LedgerEventType.CASH_SALE)
                    .source(LedgerSource.MANUAL).enteredBy(id).idempotencyKey("seed-" + UUID.randomUUID()).build());
            em.persist(AuditLogEntity.builder().actorId(id).action("LOGIN_FAILED").detail("x").ipAddress("10.0.0.1").build());
            em.persist(AuditLogEntity.builder().actorId(UUID.randomUUID()).action("PASSWORD_RESET").targetId(id)
                    .detail("reset for a named person").ipAddress("10.0.0.2").build());

            Instant now = Instant.now();
            jdbc.update("insert into daily_income(id,user_id,shop_id,client_id,source_id,amount_paise,occurred_at,added_by,created_at,updated_at) "+
                    "values(?,?,?,?,'CASH',100,current_timestamp,?,current_timestamp,current_timestamp)",UUID.randomUUID(),id,id,UUID.randomUUID(),id);
            jdbc.update("insert into income_sources(id,user_id,shop_id,client_id,name,icon,color,sort,updated_at) "+
                    "values(?,?,?,?,'Sample','X','#112233',0,current_timestamp)",UUID.randomUUID(),id,id,UUID.randomUUID());
            jdbc.update("INSERT INTO collection_sources(user_id,client_id,name,icon,color,updated_at) "
                    + "VALUES(?,?,'Example','X','#125789',current_timestamp)", id, UUID.randomUUID());
            em.persist(new DailyCollectionEntity(id, UUID.randomUUID(), "seed-" + UUID.randomUUID(), "PAYTM",
                    2000L, "ASHA", "PAYMENT_RECEIVED", now, now));
            em.persist(new CapturedPaymentEntity(id, UUID.randomUUID(), "seed-" + UUID.randomUUID(), "expense",
                    1000L, "SHOP", now, false, now));
            em.persist(new UserSettingsEntity(id, true, 20, 0, now));
        });
    }
}
