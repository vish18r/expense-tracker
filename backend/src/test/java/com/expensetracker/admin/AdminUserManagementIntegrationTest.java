package com.expensetracker.admin;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.entity.user.UserRole;
import com.expensetracker.domain.repository.user.UserRepository;
import com.expensetracker.support.RoleUserFactory;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** Super admin user management and the audit log. Runs in its own database so the "last super admin" rule is exact. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = "spring.datasource.url=jdbc:h2:mem:adminusers;DB_CLOSE_DELAY=-1")
class AdminUserManagementIntegrationTest {

    private static final String TEMP_PASSWORD = "Temp-Pass-12345";

    @Autowired
    private MockMvc mvc;

    @Autowired
    private RoleUserFactory users;

    @Autowired
    private UserRepository userRepository;

    private final ObjectMapper json = new ObjectMapper();

    private ResultActions create(String auth, String name, String phone, String email, String password) throws Exception {
        return mvc.perform(post("/api/admin/users").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"" + name + "\",\"phone\":\"" + phone + "\",\"email\":\"" + email
                        + "\",\"temporaryPassword\":\"" + password + "\"}"));
    }

    private ResultActions login(String identifier, String password, String ip) throws Exception {
        return mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).header("X-Forwarded-For", ip)
                .content("{\"identifier\":\"" + identifier + "\",\"password\":\"" + password + "\"}"));
    }

    @Test
    @org.springframework.transaction.annotation.Transactional
    void directoryAndUpdatesAreExclusiveToSuperAdmin() throws Exception {
        var root = users.create("directory-root@example.test", UserRole.SUPER_ADMIN);
        var admin = users.create("directory-owner@example.test", UserRole.ADMIN);
        String base = "/api/admin/users";
        String body = """
                {"firstName":"Directory","lastName":"Sample","shopName":"Demo","phone":"9100009876"}
                """;
        for (var role : new UserRole[]{UserRole.ADMIN, UserRole.GENERAL_USER, UserRole.STAFF, UserRole.USER}) {
            var token = users.bearer(users.create("dir-" + role + "@example.test", role));
            mvc.perform(get(base).header("Authorization", token)).andExpect(status().isForbidden());
            mvc.perform(put(base+"/"+admin.getId()).header("Authorization", token)
                    .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isForbidden());
            mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete(base+"/"+admin.getId())
                    .header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isForbidden());
        }
        String auth = users.bearer(root);
        mvc.perform(put(base+"/"+admin.getId()).header("Authorization", auth)
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("ADMIN"));
        mvc.perform(get(base).header("Authorization", auth).param("q","directory sample")
                .param("role","ADMIN").param("status","active").param("size","1")
                .param("created",admin.getCreatedAt().atZone(java.time.ZoneId.of("Asia/Kolkata")).toLocalDate().toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].shopName").value("Demo"))
                .andExpect(jsonPath("$.items[0].passwordHash").doesNotExist());
        mvc.perform(put(base+"/"+root.getId()).header("Authorization",auth)
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isConflict());
    }

    @Test
    void superAdminCreatesStaffWhoMustChangeThePasswordAndCanLogInWithEmailOrPhone() throws Exception {
        String auth = users.bearer(users.create("mgmt-admin1@example.test", UserRole.SUPER_ADMIN));

        create(auth, "Asha Rao", "9200000001", "asha.staff@example.test", TEMP_PASSWORD)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.role").value("STAFF"))
                .andExpect(jsonPath("$.mustChangePassword").value(true))
                .andExpect(jsonPath("$.enabled").value(true))
                .andExpect(jsonPath("$.passwordHash").doesNotExist());

        login("asha.staff@example.test", TEMP_PASSWORD, "10.2.0.1").andExpect(status().isOk())
                .andExpect(jsonPath("$.mustChangePassword").value(true)).andExpect(jsonPath("$.role").value("STAFF"));
        login("9200000001", TEMP_PASSWORD, "10.2.0.2").andExpect(status().isOk());

        // Duplicate email/phone and weak temporary passwords are rejected.
        create(auth, "Other", "9200000009", "asha.staff@example.test", TEMP_PASSWORD).andExpect(status().isConflict());
        create(auth, "Other", "9200000001", "other.staff@example.test", TEMP_PASSWORD).andExpect(status().isConflict());
        create(auth, "Other", "9200000008", "weak.staff@example.test", "short1").andExpect(status().isBadRequest());
    }

    @Test
    void disablingRevokesExistingTokensEvenAfterEnabling() throws Exception {
        String auth = users.bearer(users.create("mgmt-admin2@example.test", UserRole.SUPER_ADMIN));
        String body = create(auth, "Ravi Kumar", "9200000002", "ravi.staff@example.test", TEMP_PASSWORD)
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String staffId = json.readTree(body).get("id").asText();
        String staffToken = "Bearer " + json.readTree(
                login("ravi.staff@example.test", TEMP_PASSWORD, "10.2.0.3").andReturn().getResponse().getContentAsString())
                .get("token").asText();
        mvc.perform(get("/api/ledger/today").header("Authorization", staffToken)).andExpect(status().isForbidden());

        mvc.perform(put("/api/admin/users/" + staffId + "/disable").header("Authorization", auth))
                .andExpect(status().isOk()).andExpect(jsonPath("$.enabled").value(false));
        login("ravi.staff@example.test", TEMP_PASSWORD, "10.2.0.4").andExpect(status().isForbidden());
        mvc.perform(get("/api/ledger/today").header("Authorization", staffToken)).andExpect(status().isUnauthorized());

        mvc.perform(put("/api/admin/users/" + staffId + "/enable").header("Authorization", auth))
                .andExpect(status().isOk()).andExpect(jsonPath("$.enabled").value(true));
        login("ravi.staff@example.test", TEMP_PASSWORD, "10.2.0.5").andExpect(status().isOk());
        mvc.perform(get("/api/ledger/today").header("Authorization", staffToken)).andExpect(status().isUnauthorized());
    }

    @Test
    void resetPasswordSetsANewTemporaryPasswordAndForcesAChange() throws Exception {
        String auth = users.bearer(users.create("mgmt-admin3@example.test", UserRole.SUPER_ADMIN));
        String body = create(auth, "Meera Das", "9200000003", "meera.staff@example.test", TEMP_PASSWORD)
                .andReturn().getResponse().getContentAsString();
        String staffId = json.readTree(body).get("id").asText();

        mvc.perform(post("/api/admin/users/" + staffId + "/reset-password").header("Authorization", auth)
                .contentType(MediaType.APPLICATION_JSON).content("{\"temporaryPassword\":\"weak\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/admin/users/" + staffId + "/reset-password").header("Authorization", auth)
                .contentType(MediaType.APPLICATION_JSON).content("{\"temporaryPassword\":\"Second-Temp-9876\"}"))
                .andExpect(status().isOk());

        login("meera.staff@example.test", TEMP_PASSWORD, "10.2.0.6").andExpect(status().isUnauthorized());
        login("meera.staff@example.test", "Second-Temp-9876", "10.2.0.7").andExpect(status().isOk())
                .andExpect(jsonPath("$.mustChangePassword").value(true));
    }

    @Test
    void theLastSuperAdminCannotBeDisabledButOneOfTwoCan() throws Exception {
        // This class's database holds only super admins created by these tests; make the count exact.
        userRepository.findAll().stream().filter(u -> u.getRole() == UserRole.SUPER_ADMIN).forEach(u -> {
            u.setRole(UserRole.STAFF);
            userRepository.save(u);
        });
        UserEntity first = users.create("mgmt-last1@example.test", UserRole.SUPER_ADMIN);
        String firstAuth = users.bearer(first);

        mvc.perform(put("/api/admin/users/" + first.getId() + "/disable").header("Authorization", firstAuth))
                .andExpect(status().isConflict());
        assertTrue(userRepository.findById(first.getId()).orElseThrow().isEnabled());

        UserEntity second = users.create("mgmt-last2@example.test", UserRole.SUPER_ADMIN);
        mvc.perform(put("/api/admin/users/" + second.getId() + "/disable").header("Authorization", firstAuth))
                .andExpect(status().isOk());
        // Now `first` is the only enabled super admin again.
        mvc.perform(put("/api/admin/users/" + first.getId() + "/disable").header("Authorization", firstAuth))
                .andExpect(status().isConflict());
        assertEquals(1, userRepository.countByRoleAndEnabledTrue(UserRole.SUPER_ADMIN));
    }

    @Test
    void adminActionsAreAuditedWithoutPasswords() throws Exception {
        String auth = users.bearer(users.create("mgmt-admin4@example.test", UserRole.SUPER_ADMIN));
        create(auth, "Kiran Shah", "9200000004", "kiran.staff@example.test", "Audit-Temp-12345").andExpect(status().isCreated());

        String page = mvc.perform(get("/api/admin/audit?size=100").header("Authorization", auth))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        JsonNode items = json.readTree(page).get("items");
        boolean sawCreate = false;
        for (JsonNode item : items) {
            sawCreate |= "USER_CREATED".equals(item.get("action").asText());
        }
        assertTrue(sawCreate);
        assertFalse(page.contains("Audit-Temp-12345"));
        assertFalse(page.contains("passwordHash"));
    }

    @Test
    void listIsPagedAndNeverExposesPasswordHashes() throws Exception {
        String auth = users.bearer(users.create("mgmt-admin5@example.test", UserRole.SUPER_ADMIN));
        String page = mvc.perform(get("/api/admin/users?size=2").header("Authorization", auth))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items").isArray()).andExpect(jsonPath("$.size").value(2))
                .andReturn().getResponse().getContentAsString();
        assertFalse(page.contains("passwordHash"));
        assertFalse(page.contains("$2a$"));
    }
}
