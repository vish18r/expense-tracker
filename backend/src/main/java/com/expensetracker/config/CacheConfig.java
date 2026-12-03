package com.expensetracker.config;

import com.github.benmanes.caffeine.cache.Caffeine;
import org.springframework.boot.autoconfigure.cache.CacheManagerCustomizer;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.cache.caffeine.CaffeineCacheManager;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.concurrent.TimeUnit;

/**
 * Caching configuration. Only data that rarely changes is cached here (the category list, see
 * {@code CategoryService}) -- transactions and computed balances/summaries are never cached,
 * since they change on every write and a stale read would show the wrong numbers.
 */
@Configuration
@EnableCaching
public class CacheConfig {

    /**
     * Caffeine-backed cache manager with a 10-minute time-to-live, so a stale entry (e.g. after
     * a category is renamed on another device, if its cache-evicting request is ever missed)
     * self-heals within 10 minutes regardless.
     *
     * @return a customizer applying the shared TTL to every named cache
     */
    @Bean
    public CacheManagerCustomizer<CaffeineCacheManager> cacheManagerCustomizer() {
        return cacheManager -> cacheManager.setCaffeine(
                Caffeine.newBuilder().expireAfterWrite(10, TimeUnit.MINUTES));
    }
}
