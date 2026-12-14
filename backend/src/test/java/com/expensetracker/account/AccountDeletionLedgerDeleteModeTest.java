package com.expensetracker.account;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.expensetracker.core.service.mail.MailService;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.entity.user.UserRole;
import com.expensetracker.support.AccountDataSeeder;
import com.expensetracker.support.RoleUserFactory;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

/** LEDGER_ON_ACCOUNT_DELETE=DELETE works where the database allows it (H2 here; the Postgres trigger blocks it). */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:accountdeleteledger;DB_CLOSE_DELAY=-1",
        "app.ledger.on-account-delete=DELETE"
})
class AccountDeletionLedgerDeleteModeTest {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private RoleUserFactory users;

    @Autowired
    private AccountDataSeeder seeder;

    @Autowired
    private JdbcTemplate jdbc;

    @MockBean
    private MailService mailService;

    @Test
    void deleteModeRemovesTheLedgerEntriesInsteadOfAnonymisingThem() throws Exception {
        UserEntity user = users.create("ledger-" + UUID.randomUUID() + "@example.test", null, UserRole.USER,
                "Right-Password-123", false);
        UserEntity other = users.create("ledger-" + UUID.randomUUID() + "@example.test", null, UserRole.USER,
                "Right-Password-123", false);
        seeder.seed(user);
        seeder.seed(other);

        mvc.perform(delete("/api/me").header("Authorization", users.bearer(user))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"Right-Password-123\",\"confirm\":\"DELETE\"}"))
                .andExpect(status().isOk());

        assertEquals(0L, jdbc.queryForObject("SELECT COUNT(*) FROM ledger_entries WHERE entered_by = ?", Long.class,
                user.getId()));
        assertEquals(0L, jdbc.queryForObject("SELECT COUNT(*) FROM ledger_entries WHERE entered_by IS NULL", Long.class));
        assertEquals(1L, jdbc.queryForObject("SELECT COUNT(*) FROM ledger_entries WHERE entered_by = ?", Long.class,
                other.getId()));
    }
}
