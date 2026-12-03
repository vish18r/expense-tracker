package com.expensetracker.domain.repository.account;

import com.expensetracker.domain.entity.account.TransferEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public interface TransferRepository extends JpaRepository<TransferEntity, UUID> {

    List<TransferEntity> findByUserIdAndDeletedFalseOrderByTransferDateDesc(UUID userId);

    @Query("SELECT COALESCE(SUM(t.amount), 0) FROM TransferEntity t WHERE t.toAccountId = :accountId AND t.deleted = false")
    BigDecimal sumIncomingForAccount(@Param("accountId") UUID accountId);

    @Query("SELECT COALESCE(SUM(t.amount), 0) FROM TransferEntity t WHERE t.fromAccountId = :accountId AND t.deleted = false")
    BigDecimal sumOutgoingForAccount(@Param("accountId") UUID accountId);
}
