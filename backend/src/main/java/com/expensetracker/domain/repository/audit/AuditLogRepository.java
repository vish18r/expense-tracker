package com.expensetracker.domain.repository.audit;

import com.expensetracker.domain.entity.audit.AuditLogEntity;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.repository.Repository;

public interface AuditLogRepository extends Repository<AuditLogEntity, UUID> {

    AuditLogEntity save(AuditLogEntity entry);

    Page<AuditLogEntity> findAllByOrderByOccurredAtDesc(Pageable pageable);

    long count();
}
