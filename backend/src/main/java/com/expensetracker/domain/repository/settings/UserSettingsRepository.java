package com.expensetracker.domain.repository.settings;

import com.expensetracker.domain.entity.settings.UserSettingsEntity;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserSettingsRepository extends JpaRepository<UserSettingsEntity, UUID> {
}
