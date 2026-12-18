package com.expensetracker.core.service.settings;

import com.expensetracker.api.rest.settings.dto.UserSettingsDto;
import com.expensetracker.domain.entity.settings.UserSettingsEntity;
import com.expensetracker.domain.repository.settings.UserSettingsRepository;
import java.time.Instant;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Saves reminder settings on the server. The newer updatedAt wins. */
@Service
public class UserSettingsService {

    private final UserSettingsRepository repository;

    public UserSettingsService(UserSettingsRepository repository) {
        this.repository = repository;
    }

    @Transactional(readOnly = true)
    public UserSettingsDto get(UUID userId) {
        return repository.findById(userId)
                .map(UserSettingsService::toDto)
                .orElseGet(() -> new UserSettingsDto(false, 20, 0, Instant.EPOCH));
    }

    @Transactional
    public UserSettingsDto save(UUID userId, UserSettingsDto dto) {
        UserSettingsEntity row = repository.findById(userId).orElse(null);
        if (row == null) {
            row = new UserSettingsEntity(userId, dto.reminderEnabled(), dto.reminderHour(), dto.reminderMinute(),
                    dto.updatedAt());
        } else if (dto.updatedAt().isAfter(row.getUpdatedAt())) {
            row.apply(dto.reminderEnabled(), dto.reminderHour(), dto.reminderMinute(), dto.updatedAt());
        } else {
            return toDto(row);
        }
        return toDto(repository.saveAndFlush(row));
    }

    private static UserSettingsDto toDto(UserSettingsEntity e) {
        return new UserSettingsDto(e.isReminderEnabled(), e.getReminderHour(), e.getReminderMinute(), e.getUpdatedAt());
    }
}
