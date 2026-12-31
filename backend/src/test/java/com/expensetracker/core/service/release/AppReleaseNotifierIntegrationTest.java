package com.expensetracker.core.service.release;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.expensetracker.domain.entity.user.UserRole;
import com.expensetracker.domain.repository.notification.NotificationRepository;
import com.expensetracker.domain.repository.release.AppReleaseNoticeRepository;
import com.expensetracker.domain.repository.user.UserRepository;
import com.expensetracker.support.RoleUserFactory;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;

/** A release notice is recorded and delivered once per version; a second call does nothing. */
@SpringBootTest
@ActiveProfiles("test")
@TestPropertySource(properties = "spring.datasource.url=jdbc:h2:mem:releasenotice;DB_CLOSE_DELAY=-1")
class AppReleaseNotifierIntegrationTest {

    @Autowired
    private AppReleaseNotifier notifier;

    @Autowired
    private RoleUserFactory users;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private NotificationRepository notificationRepository;

    @Autowired
    private AppReleaseNoticeRepository releaseNoticeRepository;

    @Test
    void secondCallForSameVersionDoesNothing() {
        users.create("release-a@example.test", UserRole.USER);
        users.create("release-b@example.test", UserRole.USER);
        long userCount = userRepository.count();

        AppReleaseNotifier.Result first = notifier.releaseNotice("7.0.0", "Update available", "Version 7 is ready.");
        assertEquals("sent", first.status());
        assertEquals(userCount, first.users());
        assertEquals(0, first.pushesQueued(), "Expo push is disabled by default, so nothing is queued");
        long notificationsAfterFirst = notificationRepository.count();
        assertEquals(userCount, notificationsAfterFirst);
        assertEquals(1, releaseNoticeRepository.count());

        AppReleaseNotifier.Result second = notifier.releaseNotice("7.0.0", "Update available", "Version 7 is ready.");
        assertEquals("already sent", second.status());
        assertEquals(0, second.users());
        assertEquals(0, second.pushesQueued());
        assertEquals(notificationsAfterFirst, notificationRepository.count());
        assertEquals(1, releaseNoticeRepository.count());
    }
}
