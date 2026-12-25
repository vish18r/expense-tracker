package com.expensetracker;

import com.expensetracker.domain.entity.notification.NotificationEntity;
import com.expensetracker.domain.repository.notification.NotificationRepository;
import java.util.UUID;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@lombok.RequiredArgsConstructor
public class PersonalReminders {
    private final PersonalLedger ledger;
    private final NotificationRepository inbox;

    @Scheduled(cron="0 0 9 * * *",zone="Asia/Kolkata")
    public void notifyOwner(){
        for(var row:ledger.reminders()){
            UUID owner=(UUID)row.get("user_id");
            String action="PERSONAL:"+row.get("id");
            String key=action+":"+row.get("expected_repayment_date");
            if(inbox.existsByUserIdAndDedupKey(owner,key))continue;
            try {
                inbox.saveAndFlush(NotificationEntity.builder().userId(owner).dedupKey(key)
                    .type(NotificationEntity.Type.ALERT).actionType(action)
                    .title("Personal Transactions").body("A repayment is due. Open the friend history to review it.").build());
            }catch(org.springframework.dao.DataIntegrityViolationException race){
                if(!inbox.existsByUserIdAndDedupKey(owner,key))throw race;
            }
        }
    }
}
