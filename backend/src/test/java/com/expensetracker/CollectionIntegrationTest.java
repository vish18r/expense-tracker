package com.expensetracker;

import com.expensetracker.api.rest.collection.dto.CollectionItem;
import com.expensetracker.core.service.collection.DailyCollectionService;
import com.expensetracker.core.service.audit.AuditService;
import com.expensetracker.domain.entity.user.*;
import java.time.*;
import com.expensetracker.core.service.collection.*;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.security.test.context.support.WithMockUser;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import com.expensetracker.api.rest.ledger.dto.LedgerEntryRequest;
import com.expensetracker.domain.entity.ledger.*;
import com.expensetracker.domain.repository.ledger.LedgerEntryRepository;
import com.expensetracker.core.service.ledger.LedgerWriter;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class CollectionIntegrationTest {
    @Autowired DailyCollectionService service;
    @Autowired AuditService audit;
    @Autowired CollectionAdmin admin;
    @Autowired CollectionQueries queries;
    @Autowired MockMvc mvc;
    @Autowired org.springframework.jdbc.core.JdbcTemplate db;
    @Autowired LedgerWriter ledger;
    @Autowired LedgerEntryRepository entries;
    private final UserEntity owner = user(UserRole.SUPER_ADMIN);
    private final UserEntity staff = user(UserRole.STAFF);
    private final Instant time = Instant.parse("2026-01-01T18:29:00Z");

    private UserEntity user(UserRole role) {
        return UserEntity.builder().id(UUID.randomUUID()).role(role).build();
    }

    private CollectionItem sale(UUID id, String source, int minutes, boolean deleted, UUID actor) {
        var at = time.plusSeconds(minutes*60L);
        return new CollectionItem(id, source.equals("PAYTM") ? "fake-receipt" : null, source,
                10000, "Sample", "CASH_SALE", at, at, deleted, "Example", actor);
    }

    @Test void duplicatesAndDayBoundary() {
        var batch = new ArrayList<CollectionItem>();
        for (int i=0; i<25; i++) batch.add(sale(UUID.randomUUID(),"CASH",0,false,null));
        batch.add(sale(UUID.randomUUID(),"PAYTM",2,false,null));
        batch.add(sale(UUID.randomUUID(),"PAYTM",2,false,null));
        assertEquals(26,service.push(owner,batch).applied());
        assertEquals(0,service.push(owner,batch).applied());
        var day = LocalDate.of(2026,1,1);
        assertEquals(Map.of("byDay",Map.of("2026-01-01",250000L,"2026-01-02",10000L),
                "bySource",Map.of("CASH",250000L,"PAYTM",10000L),"cashPaise",250000L,"onlinePaise",10000L),
                service.range(owner,day,day.plusDays(1)));
    }

    @Test void editDeleteAndStaffScope() {
        audit.record(owner.getId(),"USER_CREATED",staff.getId(),"role STAFF",null);
        var id = UUID.randomUUID();
        service.push(staff,List.of(sale(id,"CASH",0,false,null)));
        service.push(staff,List.of(sale(id,"CARD",1,false,null)));
        assertEquals("CARD",service.pull(owner,null).items().get(0).source());
        assertTrue(service.pull(user(UserRole.USER),null).items().isEmpty());
        service.push(owner,List.of(sale(id,"CARD",2,true,staff.getId())));
        assertTrue(service.pull(staff,null).items().get(0).deleted());
    }

    @Test void staffCannotDeleteOwner() {
        var id = UUID.randomUUID();
        service.push(owner,List.of(sale(id,"CASH",0,false,null)));
        assertTrue(service.pull(staff,null).items().isEmpty());
        assertThrows(ResponseStatusException.class,()->service.push(staff,List.of(sale(id,"CASH",1,true,owner.getId()))));
    }

    @Test void sourceSync() {
        var source = new DailyCollectionService.Source(UUID.randomUUID(),"Example","X","#125789",time,false);
        assertEquals(1,service.saveSources(owner,List.of(source)).applied());
        assertEquals(0,service.saveSources(owner,List.of(source)).applied());
        assertEquals(List.of(source),service.sources(owner,null).items());
        assertTrue(service.sources(user(UserRole.USER),null).items().isEmpty());
    }

    @Test void ledgerCorrectionAndDeletion() {
        var id = UUID.randomUUID();
        var payment = new LedgerEntryRequest(LedgerEventType.CASH_SALE,java.math.BigDecimal.valueOf(100),
                "Sample",null,time,LedgerDirection.CREDIT,LedgerSource.MANUAL,"manual:"+id);
        var first = ledger.add(staff.getId(),payment,null).entry();
        long before = entries.count();
        service.push(staff,List.of(sale(id,"CASH",0,false,null)));
        assertEquals(before,entries.count());
        service.push(staff,List.of(sale(id,"CARD",1,false,null)));
        assertTrue(entries.existsByReversesEntryId(first.getId()));
        service.push(staff,List.of(sale(id,"CARD",2,true,null)));
        assertEquals(before+3,entries.count());
    }

    @Test void warmSummarySample() {
        var day = LocalDate.of(2026,1,1);
        var batch = new ArrayList<CollectionItem>();
        for(int i=0;i<100;i++) batch.add(sale(UUID.randomUUID(),"CASH",0,false,null));
        service.push(owner,batch);
        service.range(owner,day,day);
        long start = System.nanoTime();
        for(int i=0;i<20;i++) service.range(owner,day,day);
        System.out.println("Summary sample mean ms = " + (System.nanoTime()-start)/20000000.0);
    }

    @Test @WithMockUser(roles="STAFF")
    void forbiddenForStaff() throws Exception {
        String path="/api/admin/daily-collection";
        var id=UUID.randomUUID();
        for(var suffix:List.of("","/summary","/export.csv","/"+id+"/audit"))
            mvc.perform(get(path+suffix)).andExpect(status().isForbidden());
        for(var suffix:List.of("/"+id+"/void","/"+id+"/restore","/closing","/share-total"))
            mvc.perform(post(path+suffix).contentType("application/json").content(
                    suffix.equals("/share-total")?"true":"{\"reason\":\"Duplicate\"}")).andExpect(status().isForbidden());
    }

    @Test void searchAndAudit() {
        service.push(owner,List.of(sale(UUID.randomUUID(),"CASH",0,false,null),sale(UUID.randomUUID(),"CARD",2,false,null)));
        var p=Map.of("scope","Shop","q","SAMPLE cash 90-110","from","2026-01-01","to","2026-01-01");
        assertEquals(1,queries.search(owner,p).size());
        assertTrue(queries.search(staff,p).isEmpty());
        var rows=queries.entries(owner,p,true);
        assertEquals(1,rows.size());
        var summary=queries.summary(owner,Map.of());
        assertEquals(2,summary.days().size());
        assertEquals(queries.entries(owner,Map.of(),true).stream().mapToLong(CollectionQueries.Entry::paise).sum(),summary.total());
        assertEquals(2,admin.csv(rows).lines().count());
        assertFalse(admin.csv(rows).contains("CARD"));
        var id=rows.get(0).id();
        admin.close(owner,LocalDate.of(2026,1,1),9000);
        assertEquals(-1000L,queries.summary(owner,Map.of()).differences().get("2026-01-01"));
        admin.change(owner,id,false,"Duplicate");
        assertTrue(service.pull(owner,null).items().stream().anyMatch(CollectionItem::deleted));
        admin.change(owner,id,true,"Correction");
        assertTrue(service.pull(owner,null).items().stream().noneMatch(CollectionItem::deleted));
        var history=admin.trail(owner,id,0);
        assertTrue(history.stream().anyMatch(e->e.action().equals("COLLECTION_VOID")));
        assertTrue(history.stream().anyMatch(e->e.action().equals("COLLECTION_RESTORE")));
        var other=user(UserRole.SUPER_ADMIN);
        assertTrue(queries.entries(other,Map.of(),true).isEmpty());
        assertThrows(ResponseStatusException.class,()->admin.change(other,id,false,"Duplicate"));
    }

    @Test void personalSearch() {
        var category=UUID.randomUUID();
        db.update("insert into categories(id,user_id,name,type,created_at,updated_at,deleted) values(?,?,?, ?,current_timestamp,current_timestamp,false)",
                category,owner.getId(),"Café Sample","EXPENSE");
        var p=Map.of("scope","Categories","q","CAFE sample");
        assertEquals(1,queries.search(owner,p).size());
        assertTrue(queries.search(staff,p).isEmpty());
        for(var scope:List.of("Transactions","Payees","Messages","Notifications","Chat"))
            assertTrue(queries.search(owner,Map.of("scope",scope,"q","absent")).isEmpty());
    }

    @Test void largeShopSearchSample(){
        db.update("insert into daily_collection(id,user_id,client_id,fingerprint,source,amount_paise,payer_name,event_type,"+
                "occurred_at,created_at,updated_at) select random_uuid(),?,random_uuid(),concat('manual:',x),"+
                "'CASH',10000,'Sample','CASH_SALE',?,current_timestamp,current_timestamp from system_range(1,10000)",
                owner.getId(),time.atOffset(ZoneOffset.UTC));
        Map<String,String> p=Map.of("scope","Shop","q","Sample","from","2026-01-01","to","2026-01-01");
        assertEquals(50,queries.search(owner,p).size());
        assertEquals(10000,queries.summary(owner,p).count());
        var second=new HashMap<>(p);
        second.put("page","1");
        assertNotEquals(queries.search(owner,p).get(0).id(),queries.search(owner,second).get(0).id());
        long start=System.nanoTime();
        for(int i=0;i<5;i++)queries.search(owner,p);
        long half=System.nanoTime();
        for(int i=0;i<5;i++)queries.summary(owner,p);
        System.out.println("Warm H2 search and summary means ms " + (half-start)/5000000.0+" / "+(System.nanoTime()-half)/5000000.0);
    }
}
