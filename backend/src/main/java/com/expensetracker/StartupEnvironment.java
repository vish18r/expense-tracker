package com.expensetracker;

import java.util.Arrays;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.env.EnvironmentPostProcessor;
import org.springframework.boot.logging.DeferredLogFactory;
import org.springframework.core.env.*;
import org.springframework.util.StringUtils;

public final class StartupEnvironment implements EnvironmentPostProcessor {
    private final org.apache.commons.logging.Log log;

    public StartupEnvironment(DeferredLogFactory logs) {
        log = logs.getLog(getClass());
    }

    // Production must refuse to start without these: they are what Render provides and the app cannot run without them.
    static final String REQUIRED = "JWT_SECRET DB_URL DB_USERNAME DB_PASSWORD";
    // Production features that degrade gracefully when unset (super admin seeding, SMTP shop mail, download links).
    static final String OPTIONAL = "SUPERADMIN_EMAIL SUPERADMIN_PHONE SUPERADMIN_PASSWORD SMTP_HOST SMTP_PORT SMTP_USERNAME SMTP_PASSWORD MAIL_FROM APP_DOWNLOAD_URL";

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment env, SpringApplication app) {
        if (env.acceptsProfiles(Profiles.of("prod"))) {
            var missing = Arrays.stream(REQUIRED.split(" "))
                .filter(key -> !StringUtils.hasText((String) env.getSystemEnvironment().get(key)))
                .toList();
            if (!missing.isEmpty()) {
                throw new IllegalStateException("Missing production variables " + String.join(", ", missing));
            }
            var unset = Arrays.stream(OPTIONAL.split(" "))
                .filter(key -> !StringUtils.hasText((String) env.getSystemEnvironment().get(key)))
                .toList();
            if (!unset.isEmpty()) {
                log.warn("Production variables not set (optional features disabled): " + String.join(", ", unset));
            }
            return;
        }
        // Empty template fields must leave local defaults intact.
        var sources = env.getPropertySources();
        for (var source : sources) {
            if (source instanceof EnumerablePropertySource<?> file && file.getName().contains(".env")) {
                var values = new java.util.LinkedHashMap<String, Object>();
                for (String key : file.getPropertyNames()) {
                    Object value = file.getProperty(key);
                    if (value != null && StringUtils.hasText(value.toString())) values.put(key, value);
                }
                sources.replace(file.getName(), new MapPropertySource(file.getName(), values));
            }
        }
        if (Arrays.stream("SMTP_HOST SMTP_PORT SMTP_USERNAME SMTP_PASSWORD MAIL_FROM".split(" "))
                .anyMatch(key -> !StringUtils.hasText(env.getProperty(key)))) {
            log.warn("Development SMTP configuration is incomplete");
        }
    }
}
