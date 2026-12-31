package com.expensetracker.category;

import com.expensetracker.support.TestUserFactory;
import com.expensetracker.api.rest.category.dto.CategoryRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

@ActiveProfiles("test")
@SpringBootTest(properties={"spring.cache.type=redis","spring.data.redis.url=redis://127.0.0.1:1",
        "spring.data.redis.timeout=100ms","spring.data.redis.connect-timeout=100ms"})
class CacheFailureTest {
    @Autowired TestUserFactory factory;
    @Autowired org.springframework.cache.CacheManager caches;
    @Autowired com.expensetracker.domain.repository.user.UserRepository users;
    @Autowired com.expensetracker.core.service.category.CategoryService categories;

    @Test void unavailableRedisStillServesDatabase() {
        assertInstanceOf(org.springframework.data.redis.cache.RedisCacheManager.class,caches);
        var email="offline-cache@example.invalid";
        factory.createUserAndToken(email);
        var id=users.findByEmailIgnoreCase(email).orElseThrow().getId();
        categories.create(id,new CategoryRequest("Sample","expense"));
        assertEquals(1,categories.list(id,org.springframework.data.domain.PageRequest.of(0,10)).getTotalElements());
    }
}
