package com.expensetracker.core.service.release;

import com.expensetracker.core.service.notification.NotificationService;
import com.expensetracker.core.service.push.ExpoPushService;
import com.expensetracker.domain.entity.notification.NotificationEntity;
import com.expensetracker.domain.entity.push.ExpoPushTokenEntity;
import com.expensetracker.domain.entity.release.AppReleaseNoticeEntity;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.repository.push.ExpoPushTokenRepository;
import com.expensetracker.domain.repository.release.AppReleaseNoticeRepository;
import com.expensetracker.domain.repository.user.UserRepository;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Announces a new app version: an in-app notification for every user plus an Expo push to every
 * registered token. Idempotent per version: a second call for the same version does nothing.
 */
@Service
public class AppReleaseNotifier {

    static final String ALREADY_SENT = "already sent";
    static final String SENT = "sent";
    private static final String DEDUP_PREFIX = "app-release:";

    /**
     * Outcome of a release notice. {@code users} is the number of in-app notifications created;
     * {@code pushesQueued} is the number of Expo pushes handed off (0 while Expo push is disabled).
     */
    public record Result(String status, int users, int pushesQueued) {
    }

    private final AppReleaseNoticeRepository releaseNoticeRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final ExpoPushTokenRepository expoPushTokenRepository;
    private final ExpoPushService expoPushService;
    private final TransactionTemplate transactionTemplate;

    public AppReleaseNotifier(AppReleaseNoticeRepository releaseNoticeRepository, UserRepository userRepository,
                              NotificationService notificationService,
                              ExpoPushTokenRepository expoPushTokenRepository, ExpoPushService expoPushService,
                              PlatformTransactionManager transactionManager) {
        this.releaseNoticeRepository = releaseNoticeRepository;
        this.userRepository = userRepository;
        this.notificationService = notificationService;
        this.expoPushTokenRepository = expoPushTokenRepository;
        this.expoPushService = expoPushService;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
    }

    public Result releaseNotice(String version, String title, String body) {
        if (releaseNoticeRepository.existsByVersion(version)) {
            return new Result(ALREADY_SENT, 0, 0);
        }

        int users;
        try {
            // In-app rows and the release record commit together, so a failure never leaves a
            // half-announced version that a retry would skip.
            users = transactionTemplate.execute(status -> {
                int created = 0;
                String dedupKey = DEDUP_PREFIX + version;
                List<UUID> userIds = userRepository.findAll().stream().map(UserEntity::getId).toList();
                for (UUID userId : userIds) {
                    if (notificationService.createOnce(userId, NotificationEntity.Type.ALERT, title, body, null, dedupKey)) {
                        created++;
                    }
                }
                releaseNoticeRepository.save(AppReleaseNoticeEntity.builder()
                        .version(version).title(title).body(body).build());
                return created;
            });
        } catch (DataIntegrityViolationException raced) {
            // A concurrent call recorded this version first.
            return new Result(ALREADY_SENT, 0, 0);
        }

        List<String> tokens = expoPushTokenRepository.findAll().stream()
                .map(ExpoPushTokenEntity::getToken).toList();
        expoPushService.send(tokens, title, body, Map.of("type", "APP_RELEASE", "version", version));
        int queued = expoPushService.isEnabled() ? tokens.size() : 0;
        return new Result(SENT, users, queued);
    }
}
