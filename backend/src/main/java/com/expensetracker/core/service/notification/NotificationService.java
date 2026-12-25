package com.expensetracker.core.service.notification;

import com.expensetracker.api.rest.notification.dto.NotificationListResponse;
import com.expensetracker.api.rest.notification.dto.NotificationResponse;
import com.expensetracker.common.util.PageRequestSupport;
import com.expensetracker.domain.entity.notification.NotificationEntity;
import com.expensetracker.domain.entity.notification.NotificationEntity.Type;
import com.expensetracker.domain.repository.notification.NotificationRepository;
import java.time.Instant;
import com.expensetracker.api.rest.notification.dto.NotificationResponse.Kind;
import com.expensetracker.api.rest.notification.dto.NotificationResponse.Target;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** Creates (de-duplicated), lists and marks-read a user's in-app notifications. */
@Service
public class NotificationService {

    private final NotificationRepository notificationRepository;

    public NotificationService(NotificationRepository notificationRepository) {
        this.notificationRepository = notificationRepository;
    }

    /**
     * Creates a notification unless one with the same (user, dedupKey) already exists.
     *
     * @return true if a new notification was created
     */
    public boolean exists(UUID userId, String dedupKey) {
        return notificationRepository.existsByUserIdAndDedupKey(userId, dedupKey);
    }

    public boolean createOnce(UUID userId, Type type, String title, String body, String actionType, String dedupKey) {
        if (notificationRepository.existsByUserIdAndDedupKey(userId, dedupKey)) {
            return false;
        }
        try {
            notificationRepository.save(NotificationEntity.builder()
                    .userId(userId).type(type).title(title).body(body)
                    .actionType(actionType).dedupKey(dedupKey).build());
            return true;
        } catch (DataIntegrityViolationException raceLost) {
            return false;
        }
    }

    public NotificationListResponse list(UUID userId, String filter, int page, int size) {
        var pageable = PageRequestSupport.of(page, size);
        String f = filter == null ? "all" : filter.trim().toLowerCase(Locale.ROOT);
        Page<NotificationEntity> result = switch (f) {
            case "all" -> notificationRepository.findByUserIdAndDismissedAtIsNullOrderByCreatedAtDescIdDesc(userId, pageable);
            case "alerts" -> notificationRepository.findByUserIdAndDismissedAtIsNullAndTypeInOrderByCreatedAtDescIdDesc(
                    userId, List.of(Type.ALERT, Type.BILL), pageable);
            case "ai" -> notificationRepository.findByUserIdAndDismissedAtIsNullAndTypeInOrderByCreatedAtDescIdDesc(
                    userId, List.of(Type.AI_INSIGHT), pageable);
            case "payments" -> notificationRepository.findByUserIdAndDismissedAtIsNullAndTypeInOrderByCreatedAtDescIdDesc(
                    userId, List.of(Type.PAYMENT), pageable);
            default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "filter must be one of all, alerts, ai, payments");
        };
        return new NotificationListResponse(
                result.map(this::toResponse).getContent(),
                notificationRepository.countByUserIdAndReadAtIsNullAndDismissedAtIsNull(userId),
                result.getNumber(), result.getSize(), result.getTotalPages(), result.hasNext());
    }

    @Transactional
    public void markRead(UUID userId, UUID notificationId) {
        int updated = notificationRepository.markRead(notificationId, userId, Instant.now());
        if (updated == 0 && !notificationRepository.existsByIdAndUserId(notificationId,userId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Notification not found");
        }
    }

    @Transactional
    public int markAllRead(UUID userId) {
        return notificationRepository.markAllRead(userId, Instant.now());
    }

    public long unread(UUID owner) {
        return notificationRepository.countByUserIdAndReadAtIsNullAndDismissedAtIsNull(owner);
    }

    @Transactional
    public void dismiss(UUID owner, UUID id) {
        if (notificationRepository.dismiss(owner,id,Instant.now())==0 &&
                !notificationRepository.existsByIdAndUserId(id,owner))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    }

    // Legacy insights are standalone messages in the user's single personal transcript.
    private Target target(NotificationEntity n) {
        String[] action=java.util.Objects.toString(n.getActionType(),"").split(":",3);
        String id=action.length>1 ? action[1] : n.getId().toString();
        if (n.getType()==Type.AI_INSIGHT)
            return new Target(Kind.CHAT,id,action.length>2?action[2]:"personal");
        return switch(action[0]) {
            case "OPEN_TRANSACTION" -> new Target(Kind.TRANSACTION,id,null);
            case "OPEN_BUDGET" -> new Target(Kind.BUDGET,id,null);
            case "PERSONAL" -> new Target(Kind.PERSONAL,id,null);
            case "KHATA" -> new Target(Kind.LEDGER,id,null);
            case "REMINDER","OPEN_ADD" -> new Target(Kind.ADD,id,null);
            default -> new Target(n.getType()==Type.PAYMENT?Kind.LEDGER:Kind.INBOX,id,null);
        };
    }

    private NotificationResponse toResponse(NotificationEntity n) {
        return new NotificationResponse(n.getId(), n.getType().name(), n.getTitle(), n.getBody(),
                n.getActionType(), n.getCreatedAt(), n.getReadAt(), n.getReadAt() != null, target(n));
    }
}
