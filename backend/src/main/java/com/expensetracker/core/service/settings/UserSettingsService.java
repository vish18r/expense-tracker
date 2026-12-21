package com.expensetracker.core.service.settings;

import com.expensetracker.api.rest.settings.dto.AppearanceDto;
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

    /** The saved theme choice, or SYSTEM for a user who has never picked one. */
    @Transactional(readOnly = true)
    public AppearanceDto getAppearance(UUID userId) {
        return repository.findById(userId)
                .map(e -> new AppearanceDto(e.getThemeMode() == null ? "SYSTEM" : e.getThemeMode(), e.getThemeUpdatedAt() == null ? Instant.EPOCH : e.getThemeUpdatedAt(), e.getPalette(), e.getReduceAnimations()))
                .orElseGet(() -> new AppearanceDto("SYSTEM", Instant.EPOCH));
    }

    /** Saves the theme choice. The newer updatedAt wins. The reminder fields are not touched. */
    @Transactional
    public AppearanceDto saveAppearance(UUID userId, AppearanceDto dto) {
        UserSettingsEntity row = repository.findById(userId).orElse(null);
        if (row == null) {
            row = new UserSettingsEntity(userId, false, 20, 0, Instant.EPOCH);
            row.applyTheme(dto.themeMode(), dto.updatedAt());
            row.setAppearance(dto.palette(), dto.reduceAnimations());
            repository.saveAndFlush(row);
            return new AppearanceDto(row.getThemeMode(),row.getThemeUpdatedAt(),row.getPalette(),row.getReduceAnimations());
        }
        Instant current = row.getThemeUpdatedAt() == null ? Instant.EPOCH : row.getThemeUpdatedAt();
        if (dto.updatedAt().isAfter(current)) {
            row.applyTheme(dto.themeMode(), dto.updatedAt());
            row.setAppearance(dto.palette(), dto.reduceAnimations());
            repository.saveAndFlush(row);
            return new AppearanceDto(row.getThemeMode(),row.getThemeUpdatedAt(),row.getPalette(),row.getReduceAnimations());
        }
        return new AppearanceDto(row.getThemeMode() == null ? "SYSTEM" : row.getThemeMode(), current,row.getPalette(),row.getReduceAnimations());
    }
}
