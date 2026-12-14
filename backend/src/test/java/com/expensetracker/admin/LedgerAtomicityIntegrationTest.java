package com.expensetracker.admin;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.expensetracker.core.service.audit.AuditService;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.entity.user.UserRole;
import com.expensetracker.domain.repository.ledger.LedgerEntryRepository;
import com.expensetracker.support.RoleUserFactory;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/**
 * A ledger write is all-or-nothing: when something fails halfway (here: the audit record, which is written after
 * the entry in the same transaction), the entry, its entry number and any correction are all rolled back.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = "spring.datasource.url=jdbc:h2:mem:ledgeratomic;DB_CLOSE_DELAY=-1")
class LedgerAtomicityIntegrationTest {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private RoleUserFactory users;

    @Autowired
    private LedgerEntryRepository ledger;

    @SpyBean
    private AuditService auditService;

    private final ObjectMapper json = new ObjectMapper();

    @BeforeEach
    void resetSpy() {
        Mockito.reset(auditService);
    }

    private ResultActions add(String auth, String key, String amount) throws Exception {
        return mvc.perform(post("/api/ledger").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"eventType\":\"CASH_SALE\",\"amount\":" + amount + ",\"idempotencyKey\":\"" + key + "\"}"));
    }

    @Test
    void aFailureAfterTheInsertRollsBackTheEntryAndDoesNotBurnAnEntryNumber() throws Exception {
        UserEntity staff = users.create("atomic-staff@example.test", UserRole.STAFF);
        String auth = users.bearer(staff);
        JsonNode first = json.readTree(add(auth, "atomic-1", "10").andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString());
        long countBefore = ledger.count();

        doThrow(new IllegalStateException("forced failure")).when(auditService)
                .record(any(), eq("LEDGER_ENTRY_ADDED"), any(), any(), any());
        try {
            add(auth, "atomic-2", "20");
        } catch (Exception expected) {
            // the forced failure surfaces as a server error
        }
        assertEquals(countBefore, ledger.count(), "nothing was saved");
        assertTrue(ledger.findByIdempotencyKey("atomic-2").isEmpty(), "the key was not saved either");

        Mockito.reset(auditService);
        JsonNode next = json.readTree(add(auth, "atomic-2", "20").andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString());
        assertEquals(first.get("entryNumber").asLong() + 1, next.get("entryNumber").asLong(),
                "the rolled-back entry did not use up a number");
    }

    @Test
    void aFailedReversalLeavesNeitherTheReversalNorTheCorrection() throws Exception {
        UserEntity staff = users.create("atomic-staff2@example.test", UserRole.STAFF);
        UserEntity admin = users.create("atomic-admin@example.test", UserRole.SUPER_ADMIN);
        JsonNode original = json.readTree(add(users.bearer(staff), "atomic-orig", "50").andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString());
        UUID originalId = UUID.fromString(original.get("id").asText());
        long countBefore = ledger.count();

        doThrow(new IllegalStateException("forced failure")).when(auditService)
                .record(any(), eq("LEDGER_ENTRY_REVERSED"), any(), any(), any());
        try {
            mvc.perform(post("/api/ledger/" + originalId + "/reverse").header("Authorization", users.bearer(admin))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"reason\":\"forced\",\"correction\":{\"eventType\":\"CASH_SALE\",\"amount\":40,"
                            + "\"idempotencyKey\":\"atomic-correction\"}}"));
        } catch (Exception expected) {
            // surfaces as a server error
        }

        assertEquals(countBefore, ledger.count(), "neither the reversal nor the correction was saved");
        assertFalse(ledger.existsByReversesEntryId(originalId));
        assertTrue(ledger.findByIdempotencyKey("atomic-correction").isEmpty());

        // After the failure goes away the same reversal works, so nothing was left half-done.
        Mockito.reset(auditService);
        mvc.perform(post("/api/ledger/" + originalId + "/reverse").header("Authorization", users.bearer(admin))
                .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"retry\"}")).andExpect(status().isCreated());
        assertTrue(ledger.existsByReversesEntryId(originalId));
    }
}
