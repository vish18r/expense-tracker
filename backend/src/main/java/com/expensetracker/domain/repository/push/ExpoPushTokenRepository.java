package com.expensetracker.domain.repository.push;

import com.expensetracker.domain.entity.push.ExpoPushTokenEntity;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ExpoPushTokenRepository extends JpaRepository<ExpoPushTokenEntity, UUID> {

    Optional<ExpoPushTokenEntity> findByToken(String token);
}
