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
@TestPropertySource(properties={"baki.delivery.delay=3600000","spring.datasource.url=jdbc:h2:mem:baki;DB_CLOSE_DELAY=-1"})
class BakiIntegrationTest {
    @Autowired RoleUserFactory users;
    @Autowired UserRepository repo;
    @Autowired MockMvc mvc;
    @MockBean ShopMail mail;
    @Autowired com.fasterxml.jackson.databind.ObjectMapper mapper;

    String call(UserEntity user,MockHttpServletRequestBuilder request,int code) throws Exception {
        return mvc.perform(request.contentType(MediaType.APPLICATION_JSON).header("Authorization",users.bearer(user)))
            .andExpect(status().is(code)).andReturn().getResponse().getContentAsString();
    }

    @Autowired org.springframework.jdbc.core.JdbcTemplate jdbc;
    @Autowired com.expensetracker.BakiDelivery delivery;
    UserEntity root,owner,member;
    UUID first,second;
    final String pay="/api/khata/payments";
    String ledger;
    @org.junit.jupiter.api.BeforeEach void setup() throws Exception {
        String key=UUID.randomUUID().toString();
        root=users.create(key+"-root@example.test",SUPER_ADMIN);
        owner=users.create(key+"-owner@example.test",ADMIN);
        member=users.create(key+"-member@example.test",GENERAL_USER);
        member.setParentAdminId(owner.getId());member.setCreatedBy(owner.getId());repo.save(member);
        ledger="/api/users/"+member.getId()+"/ledger";
        first=add(1000000,2);second=add(1300000,1);
    }
    UUID add(int value,int days) throws Exception {
        var body=java.util.Map.of("clientId",UUID.randomUUID(),"amountPaise",value,"partyName","Example","itemName","Sample",
           "occurredAt",java.time.Instant.now().minusSeconds(days*86400).toString(),"dueDate","2020-01-01");
        return UUID.fromString(mapper.readTree(call(member,post("/api/khata").content(mapper.writeValueAsString(body)),200)).get("id").asText());
    }
    String payment(long value) throws Exception {
        return mapper.writeValueAsString(java.util.Map.of("amountPaise",value,"method","CASH","clientId",UUID.randomUUID(),"userId",member.getId()));
    }
    String record(String body) throws Exception {
        return mapper.readTree(call(root,post(pay).content(body),200)).get("id").asText();
    }
    void balance(long due,String status) throws Exception {
        var b=mapper.readTree(call(member,get("/api/me/ledger"),200)).get("balance");
        assertEquals(due,b.get("due").asLong());
        assertEquals(2300000-due,b.get("paid").asLong());
        assertEquals(status,b.get("status").asText());
    }
    @Test void lifecycle() throws Exception {
        String body=payment(1200000);
        String id=record(body);
        assertEquals(id,record(body));
        balance(1100000,"PARTIALLY_PAID");
        assertEquals("PAID",jdbc.queryForObject("select status from khata_entries where id=?",String.class,first));
        assertEquals(200000L,jdbc.queryForObject("select paid_paise from khata_entries where id=?",Long.class,second));
        var rejected=call(root,post(pay).content(payment(1100100)),400);
        assertEquals(1100000,mapper.readTree(rejected).path("remainingPaise").asLong());
        call(root,delete("/api/khata/"+first).content("{\"reason\":\"Correction\"}"),400);
        call(root,put("/api/khata/"+first).content(mapper.writeValueAsString(java.util.Map.of("reason","Correction","clientId",UUID.randomUUID(),"partyName","Sample","itemName","Item","amountPaise",1))),400);
        var tracker=mapper.readTree(call(owner,get("/api/khata/tracker?overdue=true"),200)).get("summary");
        var beyond=mapper.readTree(call(owner,get("/api/khata/tracker?overdue=true&page=1"),200));
        assertTrue(beyond.get("rows").isEmpty());
        assertEquals(tracker,beyond.get("summary"));
        assertEquals(1100000,tracker.get("due").asLong());
        assertEquals(1200000,tracker.get("received").asLong());
        assertTrue(call(root,get("/api/khata/tracker/export.csv?admin="+owner.getId()),200).contains("PARTIALLY_PAID"));
        String last=record(payment(1100000));balance(0,"PAID");
        String reverse=pay+"/"+last+"/reverse";
        call(root,post(reverse).content("{}"),400);
        String reason="{\"reason\":\"Correction\"}";
        call(root,post(reverse).content(reason),200);
        call(root,post(reverse).content(reason),409);
        balance(1100000,"PARTIALLY_PAID");
        var waiver=mapper.readTree(payment(1100000));
        ((com.fasterxml.jackson.databind.node.ObjectNode)waiver).put("type","WAIVER");
        call(root,post(pay).content(waiver.toString()),400);
        ((com.fasterxml.jackson.databind.node.ObjectNode)waiver).put("reason","Adjustment");
        record(waiver.toString());balance(0,"PAID");
        var b=mapper.readTree(call(root,get(ledger),200)).get("balance");
        assertEquals(1200000,b.get("received").asLong());assertEquals(1100000,b.get("waived").asLong());
    }
    @Test void permissionsAndReminders() throws Exception {
        var other=users.create(UUID.randomUUID()+"@example.test",ADMIN);
        call(other,get(ledger),404);call(owner,get(ledger),200);call(member,get(ledger),404);
        String remind="/api/khata/reminders/"+member.getId();
        for(var denied:new UserEntity[]{member,owner}){
            call(denied,post(pay).content(payment(100)),403);
            call(denied,post(pay+"/"+UUID.randomUUID()+"/reverse").content("{}"),403);
            call(denied,post(remind),403);
        }
        call(root,post(remind),200);call(root,post(remind),429);
    }
    @Test void parallel() throws Exception {
        var pool=java.util.concurrent.Executors.newFixedThreadPool(2);
        try{
            java.util.concurrent.Callable<Integer> task=()->mvc.perform(post(pay).header("Authorization",users.bearer(root))
                .contentType(MediaType.APPLICATION_JSON).content(payment(1200000))).andReturn().getResponse().getStatus();
            var left=pool.submit(task);var right=pool.submit(task);
            assertEquals(java.util.Set.of(200,400),java.util.Set.of(left.get(),right.get()));
            balance(1100000,"PARTIALLY_PAID");
        }finally{pool.shutdown();}
    }
    @Test void deliveryRetries() throws Exception {
        String body=payment(1200000);
        String id=record(body);record(body);
        assertEquals(2,jdbc.queryForObject("select count(*) from notifications where dedup_key=?",Integer.class,"baki:"+id));
        var event=jdbc.queryForObject("select id from khata_outbox where payment_id=?",UUID.class,UUID.fromString(id));
        when(mail.sendBaki(any(),anyString(),eq(event))).thenReturn(false,true);
        delivery.deliver();balance(1100000,"PARTIALLY_PAID");
        jdbc.update("update khata_outbox set next_attempt=current_timestamp where id=?",event);
        delivery.deliver();delivery.deliver();
        var message=org.mockito.ArgumentCaptor.forClass(String.class);
        verify(mail,times(2)).sendBaki(any(),message.capture(),eq(event));
        assertTrue(message.getValue().contains("11,000"));
    }

    @Test void targetedAndAppendOnly() throws Exception {
        var input=(com.fasterxml.jackson.databind.node.ObjectNode)mapper.readTree(payment(10000));
        input.put("entryId",second.toString());
        String id=record(input.toString());
        assertEquals(0L,jdbc.queryForObject("select paid_paise from khata_entries where id=?",Long.class,first));
        assertEquals(10000L,jdbc.queryForObject("select paid_paise from khata_entries where id=?",Long.class,second));
        assertEquals(1,jdbc.queryForObject("select count(*) from audit_log where action='KHATA_PAYMENT' and detail=? and target_id=?",Integer.class,id,member.getId()));
        call(member,get("/api/notifications?filter=payments"),200);
        call(member,get("/api/khata/tracker"),403);
        call(owner,get("/api/khata/tracker?admin="+root.getId()),404);
        call(root,post(pay).content(payment(0)),400);
        call(root,post(pay).content(payment(-1)),400);
        var setStatus=post("/api/khata/"+first+"/status").content("{}");
        int code=mvc.perform(setStatus.contentType(MediaType.APPLICATION_JSON).header("Authorization",users.bearer(root)))
            .andReturn().getResponse().getStatus();
        assertTrue(code==404||code==405);
        record(payment(2290000));
        assertEquals(1,jdbc.queryForObject("select count(*) from notifications where user_id=? and body like '%fully paid%'",Integer.class,member.getId()));
        assertEquals(2,jdbc.queryForObject("select count(*) from khata_outbox where user_id=?",Integer.class,member.getId()));
    }

    @Test void readTiming() throws Exception {
        jdbc.update("""
            insert into khata_entries(id,client_id,owner_admin_id,added_by,party_name,item_name,amount_paise,occurred_at,created_at,updated_at,revision)
            select random_uuid(),random_uuid(),?,?,'Example','Sample',100,current_timestamp,current_timestamp,current_timestamp,0
            from system_range(1,9998)
            """,owner.getId(),member.getId());
        for(String path:new String[]{ledger,"/api/khata/tracker"}){
            call(owner,get(path),200);
            long start=System.nanoTime();
            for(int i=0;i<3;i++)call(owner,get(path),200);
            System.out.println("Warm H2 baki "+(path.equals(ledger)?"ledger":"tracker")+" mean ms "+(System.nanoTime()-start)/3000000.0);
        }
    }
}
