package com.expensetracker.domain.entity.settings;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** Per-user reminder settings. One row per user. Schema is managed by Flyway V12. */
@Entity
@Table(name = "user_settings")
public class UserSettingsEntity {

    @Id
    private UUID userId;

    @Column(nullable = false)
    private boolean reminderEnabled;

    @Column(nullable = false)
    private int reminderHour;

    @Column(nullable = false)
    private int reminderMinute;

    @Column(nullable = false)
    private Instant updatedAt;

    /** LIGHT, DARK or SYSTEM. Null until the user picks a theme. */
    @Column(name = "theme_mode", length = 10)
    private String themeMode;

    @Column(length=1)
    private String palette;
    private Boolean reduceAnimations;

    public String getPalette() { return palette==null?"A":palette; }
    public boolean getReduceAnimations() { return Boolean.TRUE.equals(reduceAnimations); }
    public void setAppearance(String palette, Boolean reduce) {
        if (palette!=null) this.palette=palette;
        if (reduce!=null) reduceAnimations=reduce;
    }

    @Column(name = "theme_updated_at")
    private Instant themeUpdatedAt;

    protected UserSettingsEntity() {
    }

    public UserSettingsEntity(UUID userId, boolean reminderEnabled, int reminderHour, int reminderMinute,
                              Instant updatedAt) {
        this.userId = userId;
        this.reminderEnabled = reminderEnabled;
        this.reminderHour = reminderHour;
        this.reminderMinute = reminderMinute;
        this.updatedAt = updatedAt;
    }

    public void apply(boolean enabled, int hour, int minute, Instant at) {
        this.reminderEnabled = enabled;
        this.reminderHour = hour;
        this.reminderMinute = minute;
        this.updatedAt = at;
    }

    public void applyTheme(String mode, Instant at) {
        this.themeMode = mode;
        this.themeUpdatedAt = at;
    }

    public String getThemeMode() { return themeMode; }
    public Instant getThemeUpdatedAt() { return themeUpdatedAt; }

    public UUID getUserId() { return userId; }
    public boolean isReminderEnabled() { return reminderEnabled; }
    public int getReminderHour() { return reminderHour; }
    public int getReminderMinute() { return reminderMinute; }
    public Instant getUpdatedAt() { return updatedAt; }
}
