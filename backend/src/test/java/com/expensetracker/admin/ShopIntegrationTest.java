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

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.junit.jupiter.api.Assertions.*;
import static com.expensetracker.domain.entity.user.UserRole.*;
import static org.mockito.Mockito.*;
import com.expensetracker.ShopMail;
import org.springframework.boot.test.mock.mockito.MockBean;

@SpringBootTest
@AutoConfigureMockMvc(printOnlyOnFailure=false,print=org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint.NONE)
@ActiveProfiles("test")
@TestPropertySource(properties="spring.datasource.url=jdbc:h2:mem:shops;DB_CLOSE_DELAY=-1")
class ShopIntegrationTest {
    @Autowired RoleUserFactory users;
    @Autowired UserRepository repo;
    @Autowired MockMvc mvc;
    @MockBean ShopMail mail;
    @Autowired com.fasterxml.jackson.databind.ObjectMapper mapper;

    String call(UserEntity user,MockHttpServletRequestBuilder request,int code) throws Exception {
        return mvc.perform(request.contentType(MediaType.APPLICATION_JSON).header("Authorization",users.bearer(user)))
            .andExpect(status().is(code)).andReturn().getResponse().getContentAsString();
    }

    @Test void scopedLedgerAndHistory() throws Exception {
        var admin=users.create("owner@example.test",ADMIN);
        var other=users.create("other@example.test",ADMIN);
        var member=users.create("member@example.test",GENERAL_USER);
        member.setParentAdminId(admin.getId());
        repo.save(member);
        var body=mapper.writeValueAsString(java.util.Map.of("clientId",UUID.randomUUID(),"partyName","Shopper",
            "itemName","Pencil","amountPaise",1200,"reason","Correction"));
        var path="/api/khata";
        String id=mapper.readTree(call(member,post(path).content(body),200)).get("id").asText();
        assertTrue(call(member,post(path).content(body),200).contains(id));
        String row=path+"/"+id;
        call(member,put(row).content(body),403);
        call(member,delete(row).content(body),403);
        for(String route:new String[]{"/api/admin/overview","/api/admin/admins","/api/users","/api/transactions",row+"/history",path+"/export.csv"})
            call(member,get(route),403);
        call(other,put(row).content(body),404);
        call(other,post("/api/users/"+member.getId()+"/disable"),404);
        assertFalse(call(other,get(path),200).contains(id));
        assertTrue(call(admin,get(path+"/summary"),200).contains("1200"));
        assertTrue(call(admin,get(path+"/export.csv?q=Pencil"),200).contains("Pencil"));
        assertFalse(call(admin,get(path+"/export.csv?q=Missing"),200).contains("Pencil"));
        call(admin,put(row).content(body.replace("Pencil","Book")),200);
        assertTrue(call(admin,get(row+"/history"),200).contains("Pencil"));
        call(admin,delete(row).content(body),200);
        assertFalse(call(member,get(path),200).contains(id));
        call(admin,post(row+"/restore").content(body),200);
        assertTrue(call(member,get(path),200).contains(id));
    }

    @Test void inviteIsScopedAndPasswordIsConfinedToMail() throws Exception {
        var admin=users.create("manager@example.test",ADMIN);
        var root=users.create("root@example.test",SUPER_ADMIN);
        when(mail.send(any(),anyString(),anyBoolean())).thenReturn(true);
        String result=call(admin,post("/api/users").content(mapper.writeValueAsString(java.util.Map.of(
            "firstName","Sample","lastName","Member","email","invite@example.test","mobile","9000000111","role","SUPER_ADMIN"))),200);
        var password=org.mockito.ArgumentCaptor.forClass(String.class);
        verify(mail).send(any(),password.capture(),eq(false));
        assertEquals(12,password.getValue().length());
        assertFalse(result.contains(password.getValue()));
        var added=repo.findByEmailIgnoreCase("invite@example.test").orElseThrow();
        assertEquals(GENERAL_USER,added.getRole());
        assertTrue(added.isMustChangePassword());
        assertEquals(admin.getId(),added.getParentAdminId());
        assertTrue(call(admin,get("/api/users"),200).contains(added.getId().toString()));
        call(admin,get("/api/admin/overview"),403);
        call(admin,get("/api/home/summary"),200);
        String prefs=mapper.writeValueAsString(java.util.Map.of("themeMode","DARK","palette","B",
            "updatedAt","2026-01-01T00:00:00Z","reduceAnimations",true));
        call(admin,put("/api/me/appearance").content(prefs),200);
        assertTrue(call(admin,get("/api/me/appearance"),200).contains("B"));
        call(admin,put("/api/me/appearance").content(prefs.replace("2026","2025").replace("DARK","LIGHT")),200);
        assertTrue(call(admin,get("/api/me/appearance"),200).contains("DARK"));
        call(admin,put("/api/me/appearance").content(prefs.replace("DARK","INVALID")),400);
        call(root,get("/api/admin/overview"),200);
        call(root,get("/api/admin/admins"),200);
        call(admin,get("/api/users/"+added.getId()+"/audit"),200);
    }

    @Autowired com.expensetracker.core.service.auth.JwtService jwt;
    @Test void resetExpiryFirstLoginAndRevocation() throws Exception {
        var owner=users.create("scope@example.test",ADMIN);
        var user=users.create("expiry@example.test",GENERAL_USER);
        user.setParentAdminId(owner.getId());
        repo.save(user);
        String url="/api/users/"+user.getId();
        call(owner,post(url+"/reset-password"),200);
        call(user,get("/api/auth/me"),401);
        var reset=repo.findById(user.getId()).orElseThrow();
        String token="Bearer "+jwt.generateToken(reset.getEmail(),reset.getSessionVersion());
        mvc.perform(get("/api/khata").header("Authorization",token)).andExpect(status().isForbidden());
        reset.setTempPasswordExpiresAt(java.time.Instant.now().minusSeconds(1));
        repo.save(reset);
        mvc.perform(get("/api/khata").header("Authorization",token)).andExpect(status().isUnauthorized());
        call(owner,post(url+"/disable"),200);
        call(owner,post(url+"/enable"),200);
        call(user,get("/api/khata"),401);
    }

    @Autowired org.springframework.jdbc.core.JdbcTemplate jdbc;
    @Test void benchmarkScopedRead() throws Exception {
        var admin=users.create("benchmark@example.test",ADMIN);
        jdbc.update("""
            insert into khata_entries(id,client_id,owner_admin_id,added_by,party_name,item_name,amount_paise,occurred_at,created_at,updated_at,revision)
            select random_uuid(),random_uuid(),?,?,'Example','Sample',100,current_timestamp,current_timestamp,current_timestamp,0
            from system_range(1,10000)
            """,admin.getId(),UUID.randomUUID());
        for (String path: new String[]{"/api/khata","/api/khata/summary","/api/home/summary"}) {
            call(admin,get(path),200);
            long start=System.nanoTime();
            for(int i=0;i<3;i++)call(admin,get(path),200);
            System.out.println("Warm H2 "+path+" mean ms "+(System.nanoTime()-start)/3000000.0);
        }
    }
}
