package com.expensetracker.domain.repository.account;

import com.expensetracker.domain.entity.account.Account;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AccountRepository extends JpaRepository<Account, UUID> {

    List<Account> findByUserIdAndDeletedFalse(UUID userId);

    Optional<Account> findByIdAndUserId(UUID id, UUID userId);
}
