package com.expensetracker.core.service.collection;

import com.expensetracker.api.rest.ledger.dto.LedgerEntryRequest;
import com.expensetracker.core.service.audit.AuditService;
import com.expensetracker.core.service.ledger.LedgerWriter;
import com.expensetracker.domain.entity.collection.DailyCollectionEntity;
import com.expensetracker.domain.entity.ledger.*;
import com.expensetracker.domain.entity.user.*;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class CollectionAdmin {
    private final DailyCollectionService daily;
    private final LedgerWriter ledger;
    private final JdbcTemplate db;
    private final EntityManager em;
    private final AuditService audit;
    public CollectionAdmin(DailyCollectionService daily,LedgerWriter ledger,JdbcTemplate db,EntityManager em,AuditService audit){
        this.daily=daily;this.ledger=ledger;this.db=db;this.em=em;this.audit=audit;
    }

    private DailyCollectionEntity entry(UserEntity user,UUID id,boolean lock){
        CollectionQueries.admin(user);
        var row=em.find(DailyCollectionEntity.class,id,lock?LockModeType.PESSIMISTIC_WRITE:LockModeType.NONE);
        if(row==null||!daily.scope(user).contains(row.getUserId()))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return row;
    }

    @Transactional
    public void change(UserEntity user,UUID id,boolean restore,String reason){
        var row=entry(user,id,true);
        if(reason==null||reason.isBlank()||reason.length()>200)throw CollectionQueries.invalid();
        if(restore!=(row.getDeletedAt()!=null))throw new ResponseStatusException(HttpStatus.CONFLICT);
        var now=Instant.ofEpochMilli(Math.max(System.currentTimeMillis(),row.getUpdatedAt().toEpochMilli()+1));
        String safe=safeReason(reason);
        row.setVoid(user.getId(),safe,now,restore);
        if(!restore)daily.reconcileLedger(user.getId(),row);
        else if(row.getLedgerId()!=null){
            var req=new LedgerEntryRequest(LedgerEventType.valueOf(row.getEventType()),
                    BigDecimal.valueOf(row.getAmountPaise(),2),row.getPayerName(),row.getNote(),row.getOccurredAt(),
                    LedgerDirection.CREDIT,"PAYTM".equals(row.getSource())?LedgerSource.PAYTM_BUSINESS:LedgerSource.MANUAL,
                    "restore:"+UUID.randomUUID());
            row.linkLedger(ledger.reinstate(user.getId(),row.getUserId(),req).getId());
        }
        audit.record(user.getId(),restore?"COLLECTION_RESTORE":"COLLECTION_VOID",id,safe,null);
    }

    public record Event(UUID actor,String action,String reason,Instant time) {}
    @Transactional(readOnly=true)
    public List<Event> trail(UserEntity user,UUID id,int page){
        entry(user,id,false);
        return events(id,page,"COLLECTION");
    }

    List<Event> events(UUID id,int page,String module){
        if(page<0)throw CollectionQueries.invalid();
        return db.query("select actor_id,action,detail,occurred_at from audit_log where target_id=? "+
                "and action like ? order by occurred_at desc,id limit 50 offset ?",
                (r,n)->new Event(r.getObject(1,UUID.class),r.getString(2),r.getString(3),r.getTimestamp(4).toInstant()),id,module+"_%",page*50L);
    }

    @Transactional
    public void close(UserEntity user,LocalDate day,long paise){
        CollectionQueries.admin(user);
        if(day==null||paise<0)throw CollectionQueries.invalid();
        if(db.update("update closing_cash set amount_paise=? where shop_id=? and day_key=?",paise,user.getId(),day)==0)
            db.update("insert into closing_cash(id,shop_id,day_key,amount_paise) values(?,?,?,?)",UUID.randomUUID(),user.getId(),day,paise);
        audit.record(user.getId(),"CLOSING_CASH",user.getId(),day.toString(),null);
    }

    @Transactional
    public void share(UserEntity user,boolean allow){
        CollectionQueries.admin(user);
        db.update("update users set share_shop_total=? where id=?",allow,user.getId());
        audit.record(user.getId(),"SHARE_SHOP_TOTAL",user.getId(),allow?"Enabled":"Disabled",null);
    }

    public long staffTotal(UserEntity user){
        if(user.getRole()!=UserRole.STAFF)throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        var owners=db.queryForList("select u.id from users u join audit_log a on a.actor_id=u.id where "+
                "a.action='USER_CREATED' and a.detail='role STAFF' and a.target_id=? and u.role='SUPER_ADMIN' and u.share_shop_total=true",
                UUID.class,user.getId());
        if(owners.size()!=1)throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        var owner=em.find(UserEntity.class,owners.get(0));
        var day=LocalDate.now(CollectionQueries.IST);
        var totals=(Map<?,?>)daily.range(owner,day,day);
        return (long)totals.get("cashPaise")+(long)totals.get("onlinePaise");
    }

    static String safeReason(String reason) {
        if(reason==null||reason.isBlank()||reason.length()>200)throw CollectionQueries.invalid();
        return reason.strip().replaceAll("[\\p{N}₹$.,]+","…").replaceAll("[\\r\\n]+"," ");
    }

    static String cell(String value){
        if(value==null)return "";
        if(value.stripLeading().matches("(?s)^[=+@-].*"))value="'"+value;
        return "\""+value.replace("\"","\"\"")+"\"";
    }
    public String csv(List<CollectionQueries.Entry> rows){
        var out=new StringBuilder("Date IST,Time IST,Staff,Source,Payer,Note,Amount,Edited,Voided\r\n");
        for(var r:rows)out.append(String.join(",",r.day().toString(),r.time().atZone(CollectionQueries.IST).toLocalTime().toString(),
                cell(r.name()),cell(r.channel()),cell(r.payer()),cell(r.note()),BigDecimal.valueOf(r.paise(),2).toPlainString(),
                String.valueOf(r.edited()),String.valueOf(r.voided()))).append("\r\n");
        return out.toString();
    }
}
