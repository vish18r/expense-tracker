package com.expensetracker.domain.repository.payee;

import com.expensetracker.domain.entity.payee.PayeeNameEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PayeeNameRepository extends JpaRepository<PayeeNameEntity, UUID> {

    List<PayeeNameEntity> findByUserIdOrderByRawKeyAsc(UUID userId, Pageable pageable);

    Optional<PayeeNameEntity> findByUserIdAndRawKey(UUID userId, String rawKey);
}
