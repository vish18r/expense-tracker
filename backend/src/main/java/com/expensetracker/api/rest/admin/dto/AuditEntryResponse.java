package com.expensetracker.api.rest.admin.dto;

import com.expensetracker.domain.entity.audit.AuditLogEntity;
import java.time.Instant;
import java.util.UUID;

public record AuditEntryResponse(UUID id, Instant occurredAt, UUID actorId, String action, UUID targetId,
                                 String detail, String ipAddress) {
    public static AuditEntryResponse from(AuditLogEntity e) {
        return new AuditEntryResponse(e.getId(), e.getOccurredAt(), e.getActorId(), e.getAction(), e.getTargetId(),
                e.getDetail(), e.getIpAddress());
    }
}
