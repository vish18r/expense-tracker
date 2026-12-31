package com.expensetracker.category;


import com.expensetracker.api.rest.category.CategoryController;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.expensetracker.api.rest.category.dto.CategoryRequest;
import com.expensetracker.support.TestUserFactory;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Integration tests for {@link CategoryController} covering CRUD and cross-user data scoping.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CategoryScopingIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private TestUserFactory testUserFactory;

    @Autowired private org.springframework.cache.CacheManager caches;
    @Autowired private com.expensetracker.domain.repository.user.UserRepository users;

    @Test
    void pagedCacheIsScopedAndInvalidatedAfterWrite() throws Exception {
        String email="cache-test@example.invalid";
        String token=testUserFactory.createUserAndToken(email);
        String other=testUserFactory.createUserAndToken("cache-other@example.invalid");
        var owner=users.findByEmailIgnoreCase(email).orElseThrow().getId();
        var cache=java.util.Objects.requireNonNull(caches.getCache("categories"));
        mockMvc.perform(get("/api/categories").header("Authorization","Bearer "+token))
                .andExpect(status().isOk());
        org.junit.jupiter.api.Assertions.assertNotNull(cache.get(owner));
        mockMvc.perform(post("/api/categories").header("Authorization","Bearer "+token)
                .contentType("application/json")
                .content(objectMapper.writeValueAsString(new CategoryRequest("Sample","expense"))))
                .andExpect(status().isCreated());
        org.junit.jupiter.api.Assertions.assertNull(cache.get(owner));
        mockMvc.perform(get("/api/categories").header("Authorization","Bearer "+token))
                .andExpect(jsonPath("$.content[0].name").value("Sample"));
        mockMvc.perform(get("/api/categories").header("Authorization","Bearer "+other))
                .andExpect(jsonPath("$.content").isEmpty());
        mockMvc.perform(get("/api/categories?page=2147483647&size=1000")
                .header("Authorization","Bearer "+token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.content").isEmpty())
                .andExpect(jsonPath("$.size").value(100));
    }

    private final ObjectMapper objectMapper = new ObjectMapper();

    /**
     * Verifies that a created category can be listed and fetched by its owner.
     */
    @Test
    void ownerCanCreateListAndFetchCategory() throws Exception {
        String token = testUserFactory.createUserAndToken("owner-cat@example.com");

        String response = mockMvc.perform(post("/api/categories")
                        .header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(new CategoryRequest("Groceries", "expense"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Groceries"))
                .andReturn().getResponse().getContentAsString();

        String id = objectMapper.readTree(response).get("id").asText();

        mockMvc.perform(get("/api/categories/" + id).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Groceries"));

        mockMvc.perform(get("/api/categories").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
    }

    /**
     * Verifies that one user cannot read, update, or delete another user's category.
     */
    @Test
    void anotherUserCannotAccessCategory() throws Exception {
        String ownerToken = testUserFactory.createUserAndToken("owner-cat2@example.com");
        String otherToken = testUserFactory.createUserAndToken("other-cat2@example.com");

        String response = mockMvc.perform(post("/api/categories")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(new CategoryRequest("Salary", "income"))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        String id = objectMapper.readTree(response).get("id").asText();

        mockMvc.perform(get("/api/categories/" + id).header("Authorization", "Bearer " + otherToken))
                .andExpect(status().isNotFound());

        mockMvc.perform(put("/api/categories/" + id)
                        .header("Authorization", "Bearer " + otherToken)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(new CategoryRequest("Hacked", "income"))))
                .andExpect(status().isNotFound());

        mockMvc.perform(delete("/api/categories/" + id).header("Authorization", "Bearer " + otherToken))
                .andExpect(status().isNotFound());
    }

    /**
     * Verifies that requests without a valid JWT are rejected.
     */
    @Test
    void unauthenticatedRequestIsRejected() throws Exception {
        mockMvc.perform(get("/api/categories")).andExpect(status().isForbidden());
    }
}
