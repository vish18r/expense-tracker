package com.expensetracker;

import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.boot.logging.DeferredLogs;
import org.springframework.core.env.MapPropertySource;
import org.springframework.mock.env.MockEnvironment;

import static org.assertj.core.api.Assertions.*;

class StartupEnvironmentTest {
    private final StartupEnvironment startup = new StartupEnvironment(new DeferredLogs());

    @Test
    void productionRequiresRealVariablesEvenWhenFileValuesExist() {
        var env = new MockEnvironment() {
            @Override public Map<String, Object> getSystemEnvironment() { return Map.of(); }
        };
        env.setActiveProfiles("prod");
        env.setProperty("JWT_SECRET", "file-marker");
        assertThatThrownBy(() -> startup.postProcessEnvironment(env, null))
            .isInstanceOf(IllegalStateException.class)
            .hasMessageContaining("JWT_SECRET")
            .hasMessageContaining("SPRING_DATASOURCE_PASSWORD")
            .hasMessageNotContaining("file-marker");
    }

    @Test
    void devRetainsDefaultsAndRespectsHigherPrioritySources() {
        var env = new MockEnvironment();
        env.setProperty("SMTP_PORT", "2525");
        env.getPropertySources().addLast(new MapPropertySource("file .env",
            Map.of("SMTP_PORT", "587", "JWT_SECRET", "", "SMTP_HOST", "localhost")));
        startup.postProcessEnvironment(env, null);
        assertThat(env.getProperty("JWT_SECRET")).isNull();
        assertThat(env.getProperty("SMTP_PORT")).isEqualTo("2525");
        assertThat(env.getProperty("SMTP_HOST")).isEqualTo("localhost");
    }
}
