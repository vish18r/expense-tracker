package com.expensetracker.core.service.ai;

import com.expensetracker.domain.repository.ai.AiMessageRepository;
import java.time.Duration;
import java.time.Instant;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Deletes chat messages older than 90 days, once a day. */
@Component
public class AiMessageRetentionJob {

    static final Duration RETENTION = Duration.ofDays(90);

    private final AiMessageRepository aiMessageRepository;

    public AiMessageRetentionJob(AiMessageRepository aiMessageRepository) {
        this.aiMessageRepository = aiMessageRepository;
    }

    @Scheduled(cron = "0 30 3 * * *", zone = "Asia/Kolkata")
    @Transactional
    public int purge() {
        return aiMessageRepository.deleteOlderThan(Instant.now().minus(RETENTION));
    }
}
