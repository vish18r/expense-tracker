package com.expensetracker.admin;

import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.entity.user.UserRole;
import com.expensetracker.domain.repository.user.UserRepository;
import com.expensetracker.support.RoleUserFactory;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.RequestBuilder;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Role enforcement: a STAFF token (or no token, or a disabled account's token) is rejected on every admin endpoint. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = "spring.datasource.url=jdbc:h2:mem:adminsec;DB_CLOSE_DELAY=-1")
class AdminSecurityIntegrationTest {

    private static final String CREATE_BODY =
            "{\"name\":\"New Staff\",\"phone\":\"9000000001\",\"email\":\"new-staff@example.test\","
                    + "\"temporaryPassword\":\"Temp-Pass-12345\"}";

    @Autowired
    private MockMvc mvc;

    @Autowired
    private RoleUserFactory users;

    @Autowired
    private UserRepository userRepository;

    private RequestBuilder[] adminRequests(String auth) {
        UUID id = UUID.randomUUID();
        return new RequestBuilder[]{
                withAuth(post("/api/admin/users").contentType(MediaType.APPLICATION_JSON).content(CREATE_BODY), auth),
                withAuth(get("/api/admin/users"), auth),
                withAuth(put("/api/admin/users/" + id + "/disable"), auth),
                withAuth(put("/api/admin/users/" + id + "/enable"), auth),
                withAuth(post("/api/admin/users/" + id + "/reset-password").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"temporaryPassword\":\"Temp-Pass-12345\"}"), auth),
                withAuth(get("/api/admin/audit"), auth),
                withAuth(get("/api/ledger"), auth),
                withAuth(post("/api/ledger/" + id + "/reverse").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"test\"}"), auth),
        };
    }

    private static MockHttpServletRequestBuilder withAuth(MockHttpServletRequestBuilder b, String auth) {
        return auth == null ? b : b.header("Authorization", auth);
    }

    @Test
    void staffGets403OnEveryAdminEndpoint() throws Exception {
        UserEntity staff = users.create("sec-staff@example.test", UserRole.STAFF);
        for (RequestBuilder request : adminRequests(users.bearer(staff))) {
            mvc.perform(request).andExpect(status().isForbidden());
        }
    }

    @Test
    void normalUserGets403OnEveryAdminEndpointAndOnTheLedger() throws Exception {
        UserEntity user = users.create("sec-user@example.test", UserRole.USER);
        String auth = users.bearer(user);
        for (RequestBuilder request : adminRequests(auth)) {
            mvc.perform(request).andExpect(status().isForbidden());
        }
        mvc.perform(get("/api/ledger/today").header("Authorization", auth)).andExpect(status().isForbidden());
        mvc.perform(get("/api/ledger/summary").header("Authorization", auth)).andExpect(status().isForbidden());
        mvc.perform(post("/api/ledger").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"eventType\":\"CASH_SALE\",\"amount\":10,\"idempotencyKey\":\"user-k1\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void normalUsersKeepUsingThePersonalApp() throws Exception {
        UserEntity user = users.create("sec-user2@example.test", UserRole.USER);
        mvc.perform(get("/api/auth/me").header("Authorization", users.bearer(user))).andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.role").value("USER"))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.mustChangePassword").value(false));
        mvc.perform(get("/api/transactions").header("Authorization", users.bearer(user))).andExpect(status().isOk());
    }

    @Test
    void anonymousGets403OnEveryAdminEndpoint() throws Exception {
        for (RequestBuilder request : adminRequests(null)) {
            mvc.perform(request).andExpect(status().isForbidden());
        }
    }

    @Test
    void superAdminIsNotRejectedByTheRoleCheck() throws Exception {
        UserEntity admin = users.create("sec-admin@example.test", UserRole.SUPER_ADMIN);
        for (RequestBuilder request : adminRequests(users.bearer(admin))) {
            int code = mvc.perform(request).andReturn().getResponse().getStatus();
            assertNotEquals(403, code, "super admin must pass the role check");
        }
    }

    @Test
    void staffCanUseTheirOwnLedgerEndpoints() throws Exception {
        UserEntity staff = users.create("sec-staff2@example.test", UserRole.STAFF);
        String auth = users.bearer(staff);
        mvc.perform(get("/api/ledger/today").header("Authorization", auth)).andExpect(status().isOk());
        mvc.perform(get("/api/ledger/summary").header("Authorization", auth)).andExpect(status().isOk());
    }

    @Test
    void tokenOfADisabledAccountStopsWorking() throws Exception {
        UserEntity staff = users.create("sec-disabled@example.test", UserRole.STAFF);
        String auth = users.bearer(staff);
        mvc.perform(get("/api/ledger/today").header("Authorization", auth)).andExpect(status().isOk());

        staff.setEnabled(false);
        userRepository.save(staff);

        mvc.perform(get("/api/ledger/today").header("Authorization", auth)).andExpect(status().isUnauthorized());
    }
}
