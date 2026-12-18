package com.expensetracker.sync;


import com.expensetracker.api.rest.sync.SyncController;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.expensetracker.api.rest.sync.dto.CategorySyncItem;
import com.expensetracker.api.rest.sync.dto.SyncPushRequest;
import com.expensetracker.support.TestUserFactory;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Integration tests for {@link SyncController} covering push conflict resolution, pull, and backup.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SyncIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private TestUserFactory testUserFactory;

    private final ObjectMapper objectMapper = new ObjectMapper().registerModule(new JavaTimeModule());

    /**
     * Verifies that pushing a new category creates it, and that a conflicting older update
     * (an {@code updatedAt} not after the server's) is skipped, while a newer one is applied.
     */
    @Test
    void pushResolvesConflictsByLatestUpdatedAtWinning() throws Exception {
        String token = testUserFactory.createUserAndToken("sync-push@example.com");

        SyncPushRequest createRequest = new SyncPushRequest(
                List.of(new CategorySyncItem(null, "Food", "expense", false, Instant.now(), null)),
                List.of()
        );

        String createResponse = mockMvc.perform(post("/api/sync/push")
                        .header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(createRequest)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.applied").value(1))
                .andReturn().getResponse().getContentAsString();
        assertEquals(1, objectMapper.readTree(createResponse).get("applied").asInt());

        // Find the created category's id via pull.
        String pullResponse = mockMvc.perform(get("/api/sync/pull")
                        .param("since", Instant.now().minus(1, ChronoUnit.HOURS).toString())
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode categories = objectMapper.readTree(pullResponse).get("categories");
        String id = categories.get(0).get("id").asText();
        Instant serverUpdatedAt = Instant.parse(categories.get(0).get("updatedAt").asText());

        // Stale update (same or earlier updatedAt) should be skipped.
        SyncPushRequest staleUpdate = new SyncPushRequest(
                List.of(new CategorySyncItem(
                        java.util.UUID.fromString(id), "Stale Name", "expense", false, serverUpdatedAt, null
                )),
                List.of()
        );
        mockMvc.perform(post("/api/sync/push")
                        .header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(staleUpdate)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.applied").value(0))
                .andExpect(jsonPath("$.skippedDueToConflict").value(1));

        // Newer update should be applied.
        SyncPushRequest freshUpdate = new SyncPushRequest(
                List.of(new CategorySyncItem(
                        java.util.UUID.fromString(id), "Fresh Name", "expense", false,
                        serverUpdatedAt.plus(1, ChronoUnit.MINUTES), null
                )),
                List.of()
        );
        mockMvc.perform(post("/api/sync/push")
                        .header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(freshUpdate)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.applied").value(1));
    }

    /**
     * Verifies that backup exports the user's current categories.
     */
    @Test
    void backupExportsCurrentData() throws Exception {
        String token = testUserFactory.createUserAndToken("sync-backup@example.com");

        SyncPushRequest createRequest = new SyncPushRequest(
                List.of(new CategorySyncItem(null, "Travel", "expense", false, Instant.now(), null)),
                List.of()
        );
        mockMvc.perform(post("/api/sync/push")
                        .header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(createRequest)))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/backup").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.categories[0].name").value("Travel"));
    }
}
