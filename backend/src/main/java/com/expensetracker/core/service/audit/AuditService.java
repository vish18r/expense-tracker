package com.expensetracker.core.service.audit;

import com.expensetracker.domain.entity.audit.AuditLogEntity;
import com.expensetracker.domain.repository.audit.AuditLogRepository;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Writes the admin audit log. Never pass passwords, tokens, or full personal details as {@code detail}.
 * {@link #record} joins the caller's transaction (the action and its audit record commit or roll back together);
 * {@link #recordIndependently} always commits on its own, for events such as login failures that must be kept
 * even though no business transaction succeeded.
 */
@Service
public class AuditService {

    private final AuditLogRepository auditLogRepository;

    public AuditService(AuditLogRepository auditLogRepository) {
        this.auditLogRepository = auditLogRepository;
    }

    @Transactional(propagation = Propagation.REQUIRED)
    public void record(UUID actorId, String action, UUID targetId, String detail, String ipAddress) {
        save(actorId, action, targetId, detail, ipAddress);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordIndependently(UUID actorId, String action, UUID targetId, String detail, String ipAddress) {
        save(actorId, action, targetId, detail, ipAddress);
    }

    @Transactional(readOnly = true)
    public Page<AuditLogEntity> list(Pageable pageable) {
        return auditLogRepository.findAllByOrderByOccurredAtDesc(pageable);
    }

    private void save(UUID actorId, String action, UUID targetId, String detail, String ipAddress) {
        auditLogRepository.save(AuditLogEntity.builder()
                .actorId(actorId)
                .action(action)
                .targetId(targetId)
                .detail(detail == null ? null : (detail.length() > 500 ? detail.substring(0, 500) : detail))
                .ipAddress(ipAddress)
                .build());
    }
}
