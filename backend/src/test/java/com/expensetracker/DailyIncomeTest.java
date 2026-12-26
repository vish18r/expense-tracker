package com.expensetracker;

import com.expensetracker.core.service.audit.AuditService;
import com.expensetracker.core.service.collection.*;
import com.expensetracker.core.service.collection.DailyIncomeService.*;
import com.expensetracker.domain.entity.user.*;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties="spring.datasource.url=jdbc:h2:mem:incomeTest;DB_CLOSE_DELAY=-1")
@ActiveProfiles("test")
@AutoConfigureMockMvc
@Transactional
class DailyIncomeTest {
    @Autowired DailyIncomeService service;
    @Autowired DailyCollectionService collection;
    @Autowired AuditService audit;
    @Autowired MockMvc mvc;
    @Autowired com.fasterxml.jackson.databind.ObjectMapper mapper;
    @org.springframework.boot.test.mock.mockito.MockBean
    com.expensetracker.core.service.auth.CurrentUserResolver current;
    @Autowired JdbcTemplate db;
    final UserEntity owner=user(UserRole.SUPER_ADMIN), staff=user(UserRole.STAFF);
    final Instant start=Instant.parse("2026-12-21T18:29:00Z");
    private UserEntity user(UserRole role){
        return UserEntity.builder().role(role).id(UUID.randomUUID()).build();
    }
    private Item item(UUID id,String source,Instant when,int version){
        return new Item(id,source,12500,"Example","Sample",when,when,when.plusSeconds(version),null,null,false);
    }

    @Test void expenseSyncDoesNotInflateLegacyIncome(){
        var id=UUID.randomUUID();
        var expense=new Item(id,"CASH",5000,"Materials",null,start,start,start,null,null,true);
        service.save(owner,List.of(expense,item(UUID.randomUUID(),"CASH",start,0)));
        assertEquals(12500,service.summary(owner,Map.of()).total());
        assertEquals(1,service.pull(owner,null).items().size());
        assertEquals(1,service.pull(owner,null,true).items().stream().filter(View::expense).count());
        assertTrue(service.pull(user(UserRole.SUPER_ADMIN),null,true).items().isEmpty());
        assertThrows(org.springframework.web.server.ResponseStatusException.class,
            ()->service.save(owner,List.of(item(id,"CASH",start,1))));
    }

    @Test void sameMinuteAndBoundary(){
        var batch=new ArrayList<Item>();
        for(int i=0;i<40;i++)batch.add(item(UUID.randomUUID(),"CASH",start,0));
        batch.add(item(UUID.randomUUID(),"CARD",start.plusSeconds(120),0));
        assertEquals(41,service.save(owner,batch));
        assertEquals(0,service.save(owner,batch));
        var summary=service.summary(owner,Map.of());
        assertEquals(2,summary.days().size());
        assertEquals(40,summary.days().get(0).count());
        assertEquals(summary.total(),summary.sources().stream().mapToLong(CollectionQueries.Rank::paise).sum());
        assertEquals(summary.total(),service.pull(owner,null).items().stream().mapToLong(View::amountPaise).sum());
        assertTrue(collection.pull(owner,null).items().isEmpty());
        var p=Map.of("q","sample cash 100-300","from","2026-12-21","to","2026-12-21");
        assertEquals(40,service.list(owner,p).size());
        assertEquals(41,service.csv(owner,p).lines().count());
        assertFalse(service.csv(owner,p).contains("CARD"));
        assertTrue(service.list(user(UserRole.SUPER_ADMIN),p).isEmpty());
    }

    @Test void editsDeletesAndAdminAudit(){
        var client=UUID.randomUUID();
        service.save(owner,List.of(item(client,"CASH",start,0),item(client,"UPI",start,1)));
        var row=service.pull(owner,null).items().get(0);
        assertEquals("UPI",row.sourceId());
        assertTrue(row.edited());
        service.remove(owner,client,"Duplicate");
        service.remove(owner,client,"Duplicate");
        assertNotNull(service.pull(owner,null).items().get(0).deletedAt());
        service.moderate(owner,row.id(),true,"Correction");
        service.moderate(owner,row.id(),false,"Duplicate");
        assertEquals(0,service.summary(owner,Map.of()).total());
        assertNotNull(service.pull(owner,null).items().get(0).deletedAt());
        service.moderate(owner,row.id(),true,"Correction");
        assertNull(service.pull(owner,null).items().get(0).deletedAt());
        assertEquals(12500,service.summary(owner,Map.of()).total());
        var actions=service.trail(owner,row.id(),0).stream().map(CollectionAdmin.Event::action).toList();
        assertTrue(actions.containsAll(List.of("INCOME_ADD","INCOME_EDIT","INCOME_DELETE","INCOME_VOID","INCOME_RESTORE")));
        assertThrows(ResponseStatusException.class,()->service.moderate(user(UserRole.SUPER_ADMIN),row.id(),false,"Duplicate"));
    }

    @Test void staffCanOnlyChangeTheirOwnToday(){
        audit.record(owner.getId(),"USER_CREATED",staff.getId(),"role STAFF",null);
        var source=new Source(UUID.randomUUID(),"Sample","X","#246813",0,start,null);
        assertEquals(1,service.saveSources(owner,List.of(source)));
        assertEquals(0,service.saveSources(owner,List.of(source)));
        assertEquals(1,service.sources(staff,null).items().size());
        var now=Instant.now();
        var other=UUID.randomUUID();
        service.save(owner,List.of(item(other,"CASH",now,0)));
        service.save(staff,List.of(item(UUID.randomUUID(),source.clientId().toString(),now,0)));
        assertEquals(2,service.pull(owner,null).items().size());
        assertEquals(1,service.list(staff,Map.of()).size());
        assertEquals(1,service.pull(staff,null).items().size());
        assertThrows(ResponseStatusException.class,()->service.save(staff,List.of(item(other,"CARD",now,1))));
        assertThrows(ResponseStatusException.class,()->service.save(staff,List.of(item(UUID.randomUUID(),"CASH",now.minusSeconds(86400),1))));
        assertThrows(ResponseStatusException.class,()->service.saveSources(staff,List.of(source)));
    }

    @Test @WithMockUser(roles="SUPER_ADMIN")
    void ownerHttpRoundTrip() throws Exception {
        org.mockito.Mockito.when(current.resolve(org.mockito.ArgumentMatchers.any())).thenReturn(owner);
        String path="/api/daily-income",admin="/api/admin/daily-income";
        var id=UUID.randomUUID();
        var first=item(id,"CASH",start,0);
        var sources=new Source(UUID.randomUUID(),"Sample","X","#123456",1,start,null);
        mvc.perform(post(path+"/sources/push").contentType("application/json")
                .content(mapper.writeValueAsBytes(new Batch<>(List.of(sources))))).andExpect(status().isOk());
        mvc.perform(get(path+"/sources/pull")).andExpect(status().isOk());
        mvc.perform(post(path+"/push").contentType("application/json")
                .content(mapper.writeValueAsBytes(new Batch<>(List.of(first))))).andExpect(status().isOk());
        mvc.perform(post(path).contentType("application/json").content(mapper.writeValueAsBytes(first)))
                .andExpect(status().isOk());
        mvc.perform(put(path+"/"+id).contentType("application/json")
                .content(mapper.writeValueAsBytes(item(id,"CARD",start,1)))).andExpect(status().isOk());
        var pulled=mvc.perform(get(path+"/pull")).andExpect(status().isOk()).andReturn();
        var rows=mapper.readTree(pulled.getResponse().getContentAsByteArray()).get("items");
        assertEquals(1,rows.size());
        assertEquals("CARD",rows.get(0).get("sourceId").asText());
        var serverId=rows.get(0).get("id").asText();
        for(String suffix:List.of("","/summary","/export.csv","/"+serverId+"/audit"))
            mvc.perform(get(admin+suffix)).andExpect(status().isOk());
        for(String verb:List.of("void","restore"))
            mvc.perform(post(admin+"/"+serverId+"/"+verb).contentType("application/json")
                    .content("{\"reason\":\"Correction\"}")).andExpect(status().isOk());
        mvc.perform(delete(path+"/"+id)).andExpect(status().isOk());
        assertTrue(service.list(owner,Map.of()).isEmpty());
    }

    @Test @WithMockUser(roles="STAFF")
    void staffDenied() throws Exception {
        String base="/api/admin/daily-income";
        UUID id=UUID.randomUUID();
        for(var path:List.of("","/summary","/export.csv","/"+id+"/audit"))
            mvc.perform(get(base+path)).andExpect(status().isForbidden());
        for(var action:List.of("void","restore"))
            mvc.perform(post(base+"/"+id+"/"+action).contentType("application/json").content("{\"reason\":\"Duplicate\"}"))
                    .andExpect(status().isForbidden());
    }

    @Test void benchmarkAndReinstall(){
        db.update("insert into daily_income(id,shop_id,user_id,client_id,added_by,source_id,amount_paise,occurred_at,created_at,updated_at) "+
                "select random_uuid(),?,?,random_uuid(),?,'CASH',12500,?,current_timestamp,current_timestamp from system_range(1,10000)",
                owner.getId(),owner.getId(),owner.getId(),start.atOffset(ZoneOffset.UTC));
        var p=Map.of("from","2026-12-21","to","2026-12-21","q","cash");
        var ids=new HashSet<UUID>();
        UUID cursor=null;
        long total=0;
        do{
            var page=service.pull(owner,cursor);
            assertTrue(page.items().size()<=500);
            for(var entry:page.items()){
                assertTrue(ids.add(entry.clientId()));
                total+=entry.amountPaise();
            }
            cursor=page.nextCursor()==null?null:UUID.fromString(page.nextCursor());
        }while(cursor!=null);
        assertEquals(10000,ids.size());
        assertEquals(total,service.summary(owner,p).total());
        assertEquals(50,service.list(owner,p).size());
        long a=System.nanoTime();
        for(int i=0;i<5;i++)service.list(owner,p);
        long b=System.nanoTime();
        for(int i=0;i<5;i++)service.summary(owner,p);
        System.out.println("Warm H2 income list / summary means ms "+(b-a)/5000000.0+" / "+(System.nanoTime()-b)/5000000.0);
    }
}
