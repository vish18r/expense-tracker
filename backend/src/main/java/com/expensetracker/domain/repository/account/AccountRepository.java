package com.expensetracker.domain.repository.account;

import com.expensetracker.domain.entity.account.AccountEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AccountRepository extends JpaRepository<AccountEntity, UUID> {

    List<AccountEntity> findByUserIdAndDeletedFalse(UUID userId);

    Optional<AccountEntity> findByIdAndUserId(UUID id, UUID userId);
}
