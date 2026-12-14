package com.expensetracker.admin;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.expensetracker.domain.entity.ledger.LedgerDirection;
import com.expensetracker.domain.entity.ledger.LedgerEntryEntity;
import com.expensetracker.domain.entity.ledger.LedgerEventType;
import com.expensetracker.domain.entity.ledger.LedgerSource;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.entity.user.UserRole;
import com.expensetracker.domain.repository.ledger.LedgerEntryRepository;
import com.expensetracker.support.RoleUserFactory;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.lang.reflect.Method;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.Arrays;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** The collection ledger: idempotency, numbering, role scoping, totals, reversals, time zones, append-only. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = "spring.datasource.url=jdbc:h2:mem:ledgertest;DB_CLOSE_DELAY=-1")
class LedgerIntegrationTest {

    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");

    @Autowired
    private MockMvc mvc;

    @Autowired
    private RoleUserFactory users;

    @Autowired
    private LedgerEntryRepository ledger;

    private final ObjectMapper json = new ObjectMapper();
    private final AtomicInteger keys = new AtomicInteger();

    private String key() {
        return "test-key-" + UUID.randomUUID() + "-" + keys.incrementAndGet();
    }

    private ResultActions add(String auth, String eventType, String amount, String key, String extra) throws Exception {
        return mvc.perform(post("/api/ledger").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"eventType\":\"" + eventType + "\",\"amount\":" + amount + ",\"idempotencyKey\":\"" + key + "\""
                        + (extra == null ? "" : "," + extra) + "}"));
    }

    private JsonNode body(ResultActions r) throws Exception {
        return json.readTree(r.andReturn().getResponse().getContentAsString());
    }

    private UserEntity staff() {
        return users.create("ledger-staff-" + UUID.randomUUID() + "@example.test", UserRole.STAFF);
    }

    @Test
    void entryIsSavedUnderTheCallersOwnIdWithTheDerivedDirection() throws Exception {
        UserEntity staff = staff();
        JsonNode entry = body(add(users.bearer(staff), "CASH_SALE", "100.50", key(), "\"payerName\":\"ASHA\"")
                .andExpect(status().isCreated()));
        assertEquals(staff.getId().toString(), entry.get("enteredBy").asText());
        assertEquals("CREDIT", entry.get("direction").asText());
        assertEquals("CASH_SALE", entry.get("eventType").asText());
        assertEquals("MANUAL", entry.get("source").asText());
        assertEquals(0, new BigDecimal("100.50").compareTo(entry.get("amount").decimalValue()));
        assertTrue(entry.get("entryNumber").asLong() > 0);
    }

    @Test
    void theSameIdempotencyKeyTwiceSavesOneEntry() throws Exception {
        UserEntity staff = staff();
        String auth = users.bearer(staff);
        String key = key();
        JsonNode first = body(add(auth, "UPI_SALE", "20.00", key, "\"payerName\":\"RAVI\"").andExpect(status().isCreated()));
        JsonNode second = body(add(auth, "UPI_SALE", "20.00", key, "\"payerName\":\"RAVI\"").andExpect(status().isOk()));
        assertEquals(first.get("id").asText(), second.get("id").asText());
        assertEquals(first.get("entryNumber").asLong(), second.get("entryNumber").asLong());

        JsonNode today = json.readTree(mvc.perform(get("/api/ledger/today").header("Authorization", auth))
                .andReturn().getResponse().getContentAsString());
        assertEquals(1, today.get("entries").size());
        assertEquals(1, today.get("totals").get("paymentCount").asLong());
    }

    @Test
    void anotherUsersKeyIsNeverRevealed() throws Exception {
        String key = key();
        add(users.bearer(staff()), "CASH_SALE", "5", key, null).andExpect(status().isCreated());
        add(users.bearer(staff()), "CASH_SALE", "5", key, null).andExpect(status().isConflict());
    }

    @Test
    void entryNumbersAreConsecutive() throws Exception {
        String auth = users.bearer(staff());
        long a = body(add(auth, "CASH_SALE", "1", key(), null)).get("entryNumber").asLong();
        long b = body(add(auth, "CASH_SALE", "1", key(), null)).get("entryNumber").asLong();
        long c = body(add(auth, "UPI_SALE", "1", key(), null)).get("entryNumber").asLong();
        assertEquals(a + 1, b);
        assertEquals(b + 1, c);
    }

    @Test
    void invalidEntriesAreRejected() throws Exception {
        String auth = users.bearer(staff());
        add(auth, "UPI_SALE", "10", key(), "\"direction\":\"DEBIT\"").andExpect(status().isBadRequest());
        add(auth, "OTHER", "10", key(), null).andExpect(status().isBadRequest());
        add(auth, "REVERSAL", "10", key(), "\"direction\":\"DEBIT\"").andExpect(status().isBadRequest());
        add(auth, "CASH_SALE", "10", key(), "\"source\":\"PAYTM_BUSINESS\"").andExpect(status().isBadRequest());
        add(auth, "CASH_SALE", "0", key(), null).andExpect(status().isBadRequest());
        add(auth, "CASH_SALE", "-5", key(), null).andExpect(status().isBadRequest());
        add(auth, "CASH_SALE", "1.234", key(), null).andExpect(status().isBadRequest());
        add(auth, "CASH_SALE", "10", key(), "\"occurredAt\":\"" + Instant.now().plusSeconds(3600) + "\"")
                .andExpect(status().isBadRequest());
        add(auth, "OTHER", "10", key(), "\"direction\":\"DEBIT\"").andExpect(status().isCreated());
    }

    @Test
    void settlementsAreShownButNeverCountedAsSales() throws Exception {
        UserEntity staff = staff();
        String auth = users.bearer(staff);
        add(auth, "UPI_SALE", "500", key(), null).andExpect(status().isCreated());
        add(auth, "CASH_SALE", "300", key(), null).andExpect(status().isCreated());
        add(auth, "SETTLEMENT", "700", key(), null).andExpect(status().isCreated());

        JsonNode today = json.readTree(mvc.perform(get("/api/ledger/today").header("Authorization", auth))
                .andReturn().getResponse().getContentAsString());
        assertEquals(3, today.get("entries").size(), "the settlement is listed");
        JsonNode totals = today.get("totals");
        assertEquals(0, new BigDecimal("800").compareTo(totals.get("sales").decimalValue()));
        assertEquals(0, new BigDecimal("800").compareTo(totals.get("credits").decimalValue()));
        assertEquals(0, new BigDecimal("700").compareTo(totals.get("debits").decimalValue()));
        assertEquals(0, new BigDecimal("100").compareTo(totals.get("net").decimalValue()));
        assertEquals(2, totals.get("paymentCount").asLong());
        assertTrue(totals.get("byUser").isNull(), "staff never get the by-user breakdown");
    }

    @Test
    void staffSeeOnlyTheirOwnEntriesAndTheSuperAdminSeesEverything() throws Exception {
        UserEntity a = staff();
        UserEntity b = staff();
        UserEntity admin = users.create("ledger-admin-" + UUID.randomUUID() + "@example.test", UserRole.SUPER_ADMIN);
        add(users.bearer(a), "CASH_SALE", "11", key(), null).andExpect(status().isCreated());
        add(users.bearer(b), "CASH_SALE", "22", key(), null).andExpect(status().isCreated());

        JsonNode asA = json.readTree(mvc.perform(get("/api/ledger/today").header("Authorization", users.bearer(a)))
                .andReturn().getResponse().getContentAsString());
        assertEquals(1, asA.get("entries").size());
        assertEquals(a.getId().toString(), asA.get("entries").get(0).get("enteredBy").asText());

        JsonNode asAdmin = json.readTree(mvc.perform(get("/api/ledger/today").header("Authorization", users.bearer(admin)))
                .andReturn().getResponse().getContentAsString());
        assertTrue(asAdmin.get("entries").size() >= 2);
        JsonNode byUser = asAdmin.get("totals").get("byUser");
        assertTrue(byUser.isArray());
        boolean sawA = false;
        boolean sawB = false;
        for (JsonNode u : byUser) {
            sawA |= u.get("userId").asText().equals(a.getId().toString());
            sawB |= u.get("userId").asText().equals(b.getId().toString());
        }
        assertTrue(sawA && sawB);

        // The admin-only listing works with filters; a staff user's own id filter returns only theirs.
        JsonNode filtered = json.readTree(mvc.perform(get("/api/ledger?user=" + a.getId() + "&eventType=CASH_SALE")
                .header("Authorization", users.bearer(admin))).andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString());
        assertEquals(1, filtered.get("items").size());
    }

    @Test
    void reversalCancelsTheEntryAndTheCorrectionIsSavedTogether() throws Exception {
        UserEntity staff = staff();
        UserEntity admin = users.create("ledger-admin-" + UUID.randomUUID() + "@example.test", UserRole.SUPER_ADMIN);
        String staffAuth = users.bearer(staff);
        String adminAuth = users.bearer(admin);
        JsonNode original = body(add(staffAuth, "UPI_SALE", "250", key(), "\"payerName\":\"MEERA\"").andExpect(status().isCreated()));
        String id = original.get("id").asText();

        // A reason is required; a staff user cannot reverse.
        mvc.perform(post("/api/ledger/" + id + "/reverse").header("Authorization", adminAuth)
                .contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isBadRequest());
        mvc.perform(post("/api/ledger/" + id + "/reverse").header("Authorization", staffAuth)
                .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"typo\"}")).andExpect(status().isForbidden());

        String correctionKey = key();
        JsonNode result = json.readTree(mvc.perform(post("/api/ledger/" + id + "/reverse")
                .header("Authorization", adminAuth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":\"typo in amount\",\"correction\":{\"eventType\":\"UPI_SALE\",\"amount\":200,"
                        + "\"payerName\":\"MEERA\",\"idempotencyKey\":\"" + correctionKey + "\"}}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
        JsonNode reversal = result.get("reversal");
        assertEquals("REVERSAL", reversal.get("eventType").asText());
        assertEquals("DEBIT", reversal.get("direction").asText(), "opposite of the original CREDIT");
        assertEquals(id, reversal.get("reversesEntryId").asText());
        assertEquals("typo in amount", reversal.get("reversalReason").asText());
        assertEquals(staff.getId().toString(), reversal.get("enteredBy").asText(), "stays with the original staff member");
        assertEquals(original.get("occurredAt").asText(), reversal.get("occurredAt").asText(), "same moment as the original");
        assertEquals(0, new BigDecimal("200").compareTo(result.get("corrected").get("amount").decimalValue()));

        // The staff member's own day now nets out: 250 - 250 + 200.
        JsonNode today = json.readTree(mvc.perform(get("/api/ledger/today").header("Authorization", staffAuth))
                .andReturn().getResponse().getContentAsString());
        JsonNode totals = today.get("totals");
        assertEquals(0, new BigDecimal("450").compareTo(totals.get("credits").decimalValue()));
        assertEquals(0, new BigDecimal("250").compareTo(totals.get("debits").decimalValue()));
        assertEquals(0, new BigDecimal("200").compareTo(totals.get("net").decimalValue()));
        assertEquals(0, new BigDecimal("200").compareTo(totals.get("sales").decimalValue()), "the reversed sale is not counted");
        assertEquals(1, totals.get("paymentCount").asLong(), "only the corrected sale is live");
        boolean originalMarkedReversed = false;
        for (JsonNode e : today.get("entries")) {
            if (e.get("id").asText().equals(id)) {
                originalMarkedReversed = e.get("reversed").asBoolean();
            }
        }
        assertTrue(originalMarkedReversed);

        // It cannot be reversed twice, and a reversal cannot itself be reversed.
        mvc.perform(post("/api/ledger/" + id + "/reverse").header("Authorization", adminAuth)
                .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"again\"}")).andExpect(status().isConflict());
        mvc.perform(post("/api/ledger/" + reversal.get("id").asText() + "/reverse").header("Authorization", adminAuth)
                .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"undo\"}")).andExpect(status().isConflict());
        mvc.perform(post("/api/ledger/" + UUID.randomUUID() + "/reverse").header("Authorization", adminAuth)
                .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"missing\"}")).andExpect(status().isNotFound());
    }

    @Test
    void dayBoundariesFollowAsiaKolkataMidnight() throws Exception {
        UserEntity staff = staff();
        String auth = users.bearer(staff);
        LocalDate day = LocalDate.of(2026, 1, 10);
        Instant lastSecond = ZonedDateTime.of(day.getYear(), 1, 10, 23, 59, 59, 0, IST).toInstant();
        Instant midnight = ZonedDateTime.of(day.getYear(), 1, 11, 0, 0, 0, 0, IST).toInstant();
        Instant earlyMorning = ZonedDateTime.of(day.getYear(), 1, 10, 0, 0, 0, 0, IST).toInstant();
        add(auth, "CASH_SALE", "10", key(), "\"occurredAt\":\"" + earlyMorning + "\"").andExpect(status().isCreated());
        add(auth, "CASH_SALE", "20", key(), "\"occurredAt\":\"" + lastSecond + "\"").andExpect(status().isCreated());
        add(auth, "CASH_SALE", "40", key(), "\"occurredAt\":\"" + midnight + "\"").andExpect(status().isCreated());

        // 23:59:59 IST still belongs to the 10th; 00:00:00 IST belongs to the 11th.
        assertDaySales(auth, "2026-01-10", "30");
        assertDaySales(auth, "2026-01-11", "40");
        // The same instants are on different UTC dates than IST dates (18:30 UTC rollover), so this fails if UTC were used.
        assertDaySales(auth, "2026-01-09", "0");
    }

    private void assertDaySales(String auth, String date, String expected) throws Exception {
        JsonNode summary = json.readTree(mvc.perform(get("/api/ledger/summary?date=" + date).header("Authorization", auth))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        assertEquals(0, new BigDecimal(expected).compareTo(summary.get("totals").get("sales").decimalValue()),
                "sales on " + date);
    }

    @Test
    void capturedPaytmPaymentUsesTheFingerprintAsTheKey() throws Exception {
        String auth = users.bearer(staff());
        String fingerprint = "a".repeat(64);
        add(auth, "UPI_SALE", "1", fingerprint, "\"payerName\":\"ASHA\",\"source\":\"PAYTM_BUSINESS\"")
                .andExpect(status().isCreated()).andExpect(jsonPath("$.source").value("PAYTM_BUSINESS"));
        add(auth, "UPI_SALE", "1", fingerprint, "\"payerName\":\"ASHA\",\"source\":\"PAYTM_BUSINESS\"")
                .andExpect(status().isOk());
        JsonNode today = json.readTree(mvc.perform(get("/api/ledger/today").header("Authorization", auth))
                .andReturn().getResponse().getContentAsString());
        assertEquals(1, today.get("entries").size());
    }

    @Test
    void theRepositoryHasNoUpdateOrDeleteAndAnImmutableEntryCannotBeChanged() throws Exception {
        for (Method m : LedgerEntryRepository.class.getMethods()) {
            String n = m.getName().toLowerCase();
            assertFalse(n.startsWith("delete") || n.startsWith("remove") || n.startsWith("update"),
                    "append-only repository must not expose " + m.getName());
        }
        assertTrue(Arrays.stream(LedgerEntryEntity.class.getMethods()).noneMatch(m -> m.getName().startsWith("set")),
                "ledger entries have no setters");

        UserEntity staff = staff();
        JsonNode created = body(add(users.bearer(staff), "CASH_SALE", "75", key(), null).andExpect(status().isCreated()));
        UUID id = UUID.fromString(created.get("id").asText());
        LedgerEntryEntity stored = ledger.findById(id).orElseThrow();

        // Try to overwrite the same row with a different amount: the immutable entity ignores the change.
        ledger.saveAndFlush(LedgerEntryEntity.builder().id(id).entryNumber(stored.getEntryNumber())
                .occurredAt(stored.getOccurredAt()).payerName("CHANGED").amount(new BigDecimal("9999.00"))
                .direction(LedgerDirection.DEBIT).eventType(LedgerEventType.EXPENSE).source(LedgerSource.MANUAL)
                .enteredBy(stored.getEnteredBy()).idempotencyKey(stored.getIdempotencyKey())
                .createdAt(stored.getCreatedAt()).build());
        LedgerEntryEntity reloaded = ledger.findById(id).orElseThrow();
        assertEquals(0, new BigDecimal("75").compareTo(reloaded.getAmount()));
        assertEquals(LedgerEventType.CASH_SALE, reloaded.getEventType());
        assertNotNull(reloaded.getEnteredBy());
    }

    @Test
    void anonymisingADeletedUsersEntriesOnlyClearsEnteredBy() throws Exception {
        UserEntity staff = staff();
        JsonNode created = body(add(users.bearer(staff), "CASH_SALE", "33", key(), "\"payerName\":\"KIRAN\"")
                .andExpect(status().isCreated()));
        UUID id = UUID.fromString(created.get("id").asText());

        assertEquals(1, ledger.anonymiseEnteredBy(staff.getId()));

        LedgerEntryEntity after = ledger.findById(id).orElseThrow();
        assertEquals(null, after.getEnteredBy());
        assertEquals(0, new BigDecimal("33").compareTo(after.getAmount()));
        assertEquals("KIRAN", after.getPayerName());
    }
}
