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

@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureMockMvc(printOnlyOnFailure=false,print=org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint.NONE)
@ActiveProfiles("test")
@TestPropertySource(properties={"server.address=127.0.0.1","baki.delivery.delay=3600000","spring.datasource.url=jdbc:h2:mem:personal;DB_CLOSE_DELAY=-1"})
class PersonalIntegrationTest {
    @Autowired RoleUserFactory users;
    @Autowired UserRepository repo;
    @Autowired MockMvc mvc;
    @MockBean ShopMail mail;
    @Autowired com.fasterxml.jackson.databind.ObjectMapper mapper;

    String call(UserEntity user,MockHttpServletRequestBuilder request,int code) throws Exception {
        return mvc.perform(request.contentType(MediaType.APPLICATION_JSON).header("Authorization",users.bearer(user)))
            .andExpect(status().is(code)).andReturn().getResponse().getContentAsString();
    }

    static final String BASE="/api/personal-transactions";
    UserEntity owner,other;
    String a,b;
    @org.junit.jupiter.api.BeforeEach void setup() throws Exception {
        owner=users.create(UUID.randomUUID()+"@example.test",ADMIN);
        other=users.create(UUID.randomUUID()+"@example.test",SUPER_ADMIN);
        a=friend("First"); b=friend("Second");
    }
    String friend(String name)throws Exception{
        return json(post(BASE+"/friends").content(mapper.writeValueAsString(java.util.Map.of("name",name,"phoneNumber","1234567890")))).get("id").asText();
    }
    com.fasterxml.jackson.databind.JsonNode json(MockHttpServletRequestBuilder request)throws Exception{
        return mapper.readTree(call(owner,request,200));
    }
    String body(String id,int value,boolean receive,int day)throws Exception{
        var fields=new java.util.HashMap<String,Object>();
        fields.put("friendId",id);fields.put("clientId",UUID.randomUUID());fields.put("amount",value);
        fields.put("transactionDate","2020-01-0"+day);
        fields.put("transactionType",receive?"MONEY_RECEIVED":"MONEY_GIVEN");
        fields.put("paymentMethod","UPI");
        if(!receive)fields.put("expectedRepaymentDate",day==1?"2020-01-02":"2099-01-01");
        return mapper.writeValueAsString(fields);
    }
    String add(String id,int value,boolean receive,int day)throws Exception{
        return json(post(BASE+"/transactions").content(body(id,value,receive,day))).get("id").asText();
    }
    @Test void exampleAndChanges()throws Exception{
        String loan=add(a,10000,false,1);
        add(b,5000,false,2);add(a,2000,false,3);add(a,2000,true,4);add(b,1000,true,5);
        var s=json(get(BASE+"/summary"));
        assertEquals(17000,s.get("totalMoneyGiven").asInt());
        assertEquals(3000,s.get("totalMoneyReceived").asInt());
        assertEquals(14000,s.get("outstandingBalance").asInt());
        assertEquals(2,s.get("pendingFriends").asInt());
        assertEquals(2,s.get("partiallyPaidFriends").asInt());
        assertEquals(1,s.get("overdueFriends").asInt());
        var home=json(get("/api/home/summary"));
        assertEquals(-14000,json(get("/api/dashboard/overview?month=2020-01")).get("balance").asInt());
        assertEquals(-14000,json(get("/api/me/stats")).get("balance").asInt());
        assertEquals(-14000,home.get("availableBalance").asInt());
        assertEquals(0,home.get("monthIncome").asInt()+home.get("monthExpense").asInt());
        var page=json(get(BASE+"/friends/"+a+"/transactions?size=1"));
        assertEquals("2020-01-04",page.at("/items/0/transactionDate").asText());
        assertEquals("First",page.at("/items/0/name").asText());
        assertTrue(page.get("hasNext").asBoolean());
        assertEquals(10000,page.at("/items/0/runningBalance").asInt());
        assertEquals(1,json(get(BASE+"/friends?q=first&overdue=true")).get("items").size());
        assertEquals(2,json(get(BASE+"/friends?q=1234&status=PENDING&sort=balance")).get("items").size());
        assertEquals(1,json(get(BASE+"/transactions?method=UPI&type=MONEY_RECEIVED&start=2020-01-05")).get("items").size());
        assertEquals(3000,json(get(BASE+"/reports")).at("/0/received").asInt());
        assertTrue(call(owner,get(BASE+"/export"),200).contains("MONEY_GIVEN"));
        call(owner,delete(BASE+"/transactions/"+loan),200);
        assertEquals("SETTLED",json(get(BASE+"/friends/"+a)).get("repaymentStatus").asText());
        String next=add(a,500,false,5);
        assertEquals(500,json(get(BASE+"/friends/"+a)).get("outstandingBalance").asInt());
        call(owner,put(BASE+"/transactions/"+next).content(body(a,750,false,5)),200);
        assertEquals(750,json(get(BASE+"/transactions/"+next)).get("runningBalance").asInt());
        call(owner,delete(BASE+"/friends/"+a),200);
        assertEquals(3,json(get(BASE+"/friends/"+a+"/transactions")).get("items").size());
        call(owner,post(BASE+"/friends/"+a+"/restore"),200);
    }
    @Test void validationAndIsolation()throws Exception{
        String payload=body(a,100,false,1);
        var first=json(post(BASE+"/transactions").content(payload));
        assertEquals(first,json(post(BASE+"/transactions").content(payload)));
        String id=first.get("id").asText();
        call(other,get(BASE+"/friends/"+a),404);
        call(other,delete(BASE+"/transactions/"+id),404);
        call(other,post(BASE+"/transactions").content(payload),404);
        call(users.create(UUID.randomUUID()+"@example.test",GENERAL_USER),get(BASE+"/summary"),403);
        call(owner,post(BASE+"/transactions").content(body(a,101,true,2)),409);
        for(int value:new int[]{0,-1})call(owner,post(BASE+"/transactions").content(body(a,value,false,1)),400);
        add(a,100,true,1);add(a,200,false,2);
        assertEquals(1,json(get(BASE+"/transactions?settled=true")).get("items").size());
        assertFalse(json(get(BASE+"/friends/"+a)).get("isOverdue").asBoolean());
        call(owner,delete(BASE+"/transactions/"+id),409);
        call(owner,put(BASE+"/transactions/"+id).content(body(a,100,false,3)),409);
        assertEquals(200,json(get(BASE+"/summary")).get("outstandingBalance").asInt());
    }
    @Autowired com.expensetracker.PersonalReminders reminders;
    @Test void previewAndOptIn()throws Exception{
        add(a,200,false,1);
        var preview=json(post(BASE+"/preview").content(body(a,70,true,2)));
        assertEquals(130,preview.get("balance").asInt());
        assertEquals(200,json(get(BASE+"/summary")).get("outstandingBalance").asInt());
        reminders.notifyOwner();
        assertEquals(0,json(get("/api/notifications/unread-count")).get("unreadCount").asInt());
        call(owner,put(BASE+"/friends/"+a).content(mapper.writeValueAsString(java.util.Map.of("name","Updated","reminders",true))),200);
        reminders.notifyOwner(); reminders.notifyOwner();
        assertEquals(1,json(get("/api/notifications/unread-count")).get("unreadCount").asInt());
        assertEquals(0,mapper.readTree(call(other,get("/api/notifications/unread-count"),200)).get("unreadCount").asInt());
    }
    @Test void preciseAmountsAndArchive()throws Exception{
        String raw=body(a,100,false,1);
        var tx=mapper.readTree(raw);
        ((com.fasterxml.jackson.databind.node.ObjectNode)tx).put("amount",new java.math.BigDecimal("100.59"));
        var id=json(post(BASE+"/transactions").content(tx.toString())).get("id").asText();
        add(a,100,true,1);
        assertEquals("0.59",json(get(BASE+"/friends/"+a)).get("outstandingBalance").asText());
        var loan=json(get(BASE+"/transactions/"+id));
        assertTrue(loan.get("isOverdue").asBoolean());
        assertEquals("0.59",loan.get("unpaid").asText());
        call(owner,delete(BASE+"/friends/"+a),200);
        call(owner,post(BASE+"/transactions").content(body(a,100,false,2)),409);
        assertEquals(1,json(get(BASE+"/friends?active=false")).get("items").size());
        assertEquals("0.59",json(get(BASE+"/summary")).get("outstandingBalance").asText());
        call(owner,get(BASE+"/transactions?start=invalid"),400);
        call(owner,get(BASE+"/transactions?start=2021-01-01&end=2020-01-01"),400);
        call(other,put(BASE+"/transactions/"+id).content(tx.toString()),404);
        call(other,get(BASE+"/transactions/"+id),404);
        call(other,get(BASE+"/friends/"+a+"/transactions"),404);
        assertFalse(call(other,get(BASE+"/export"),200).contains(id));
    }
    @org.springframework.boot.test.web.server.LocalServerPort int port;
    @Test @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named="personalHttp",matches="true")
    void mobileClientAgainstLocalServer()throws Exception{
        var client=new ProcessBuilder("node","scripts/personal-http.cjs",Integer.toString(port))
            .directory(new java.io.File("../mobile")).redirectOutput(ProcessBuilder.Redirect.DISCARD)
            .redirectError(ProcessBuilder.Redirect.DISCARD).start();
        try(var input=client.getOutputStream()){
            input.write(users.bearer(other).substring(7).getBytes(java.nio.charset.StandardCharsets.UTF_8));
        }
        try{
            assertTrue(client.waitFor(40,java.util.concurrent.TimeUnit.SECONDS));
            assertEquals(0,client.exitValue());
        }finally{if(client.isAlive())client.destroy();}
    }
    @Test void concurrentReceipts()throws Exception{
        add(a,100,false,1);
        var pool=java.util.concurrent.Executors.newFixedThreadPool(2);
        try{
            var start=new java.util.concurrent.CyclicBarrier(2);
            java.util.concurrent.Callable<Integer> task=()->{
                var req=post(BASE+"/transactions").content(body(a,80,true,2))
                    .contentType(MediaType.APPLICATION_JSON).header("Authorization",users.bearer(owner));
                start.await(10,java.util.concurrent.TimeUnit.SECONDS);
                return mvc.perform(req).andReturn().getResponse().getStatus();
            };
            var results=pool.invokeAll(java.util.List.of(task,task));
            assertEquals(java.util.Set.of(200,409),java.util.Set.of(results.get(0).get(),results.get(1).get()));
        }finally{pool.shutdownNow();}
    }
}
