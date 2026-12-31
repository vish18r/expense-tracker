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
public class CacheConfig implements org.springframework.cache.annotation.CachingConfigurer {
    @Bean
    public org.springframework.boot.autoconfigure.cache.RedisCacheManagerBuilderCustomizer redisCategories(
            com.fasterxml.jackson.databind.ObjectMapper mapper) {
        var type = mapper.getTypeFactory().constructCollectionType(java.util.List.class,
                com.expensetracker.api.rest.category.dto.CategoryResponse.class);
        var json = new org.springframework.data.redis.serializer.Jackson2JsonRedisSerializer<java.util.List<?>>(mapper, type);
        var configuration = org.springframework.data.redis.cache.RedisCacheConfiguration.defaultCacheConfig()
                .prefixCacheNameWith("moneylife:v1:")
                .entryTtl(java.time.Duration.ofMinutes(10))
                .disableCachingNullValues()
                .serializeValuesWith(org.springframework.data.redis.serializer.RedisSerializationContext.SerializationPair.fromSerializer(json));
        return builder -> builder.withCacheConfiguration("categories", configuration)
                .disableCreateOnMissingCache().transactionAware();
    }

    @Override
    public org.springframework.cache.interceptor.CacheErrorHandler errorHandler() {
        // Redis is optional. On failure read the database and never log the key or contents.
        return new org.springframework.cache.interceptor.CacheErrorHandler() {
            private final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(CacheConfig.class);
            private void warn() { log.warn("Category cache unavailable"); }
            public void handleCacheGetError(RuntimeException ex, org.springframework.cache.Cache c, Object key) { warn(); }
            public void handleCachePutError(RuntimeException ex, org.springframework.cache.Cache c, Object key, Object value) { warn(); }
            public void handleCacheEvictError(RuntimeException ex, org.springframework.cache.Cache c, Object key) { warn(); }
            public void handleCacheClearError(RuntimeException ex, org.springframework.cache.Cache c) { warn(); }
        };
    }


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
                Caffeine.newBuilder().maximumSize(1000).expireAfterWrite(10, TimeUnit.MINUTES));
    }
}
