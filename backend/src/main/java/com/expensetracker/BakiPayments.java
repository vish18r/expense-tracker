package com.expensetracker;

import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.repository.user.UserRepository;
import static com.expensetracker.domain.entity.user.UserRole.*;
import static org.springframework.http.HttpStatus.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.bind.annotation.*;
import org.springframework.transaction.annotation.Transactional;
import lombok.RequiredArgsConstructor;
import java.security.Principal;
import java.util.*;
import java.time.*;
import java.sql.Timestamp;

import com.expensetracker.core.service.audit.AuditService;
import com.expensetracker.core.service.notification.NotificationService;
import com.expensetracker.domain.entity.notification.NotificationEntity.Type;
import org.springframework.http.ResponseEntity;
import com.fasterxml.jackson.annotation.JsonAlias;
import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.format.DateTimeFormatter;

@RestController
@RequestMapping("/api/khata")
@RequiredArgsConstructor
@Transactional
public class BakiPayments {
    private final BakiDatabase database;
    private final UserRepository users;
    private final AuditService audit;
    private final NotificationService notifications;
    static final ZoneId IST=ZoneId.of("Asia/Kolkata");

    record Payment(UUID userId,@JsonAlias("amountPaise") Long amount,UUID entryId,String method,
                   String note,Instant paidAt,UUID clientId,String type,String reason) {}
    record Reversal(UUID clientId,String reason) {}
    record Allocation(UUID entry,long amount) {}

    private UserEntity root(Principal principal) {
        var actor=users.findByEmailIgnoreCase(principal.getName()).orElseThrow();
        if (actor.getRole()!=SUPER_ADMIN) throw new ResponseStatusException(FORBIDDEN);
        return actor;
    }

    private UserEntity lock(UUID id) {
        if (id==null || database.db.queryForList("select id from users where id=? and role='GENERAL_USER' for update",id).isEmpty())
            throw new ResponseStatusException(NOT_FOUND);
        return users.findById(id).orElseThrow();
    }

    @PostMapping("/payments")
    public Object pay(Principal principal,@RequestBody Payment p) {
        var actor=root(principal);
        String kind=p.type()==null?"PAYMENT":p.type();
        require(Set.of("PAYMENT","WAIVER").contains(kind));
        return write(actor,lock(p.userId()),p,kind,null);
    }

    @PostMapping("/payments/{id}/reverse")
    public Object reverse(Principal principal,@PathVariable UUID id,@RequestBody Reversal input) {
        var actor=root(principal);
        var found=database.db.queryForList("select * from khata_payments where id=? and type<>'REVERSAL'",id);
        if (found.isEmpty()) throw new ResponseStatusException(NOT_FOUND);
        var row=found.get(0);
        var member=lock((UUID)row.get("user_id"));
        var p=new Payment(member.getId(),number(row,"amount_paise"),(UUID)row.get("entry_id"),
            (String)row.get("method"),null,null,input.clientId()==null?UUID.randomUUID():input.clientId(),"REVERSAL",input.reason());
        return write(actor,member,p,"REVERSAL",id);
    }

    private Object write(UserEntity actor,UserEntity user,Payment p,String kind,UUID reverse) {
        var db=database.db;
        boolean undo=reverse!=null;
        String method=p.method()==null && kind.equals("WAIVER")?"OTHER":p.method();
        require(p.clientId()!=null && p.amount()!=null && method!=null && Set.of("UPI","BANK","CARD","OTHER","CASH").contains(method));
        require(p.note()==null || p.note().length()<=500);
        require(p.reason()==null || p.reason().length()<=500);
        require(kind.equals("PAYMENT") || p.reason()!=null && !p.reason().isBlank());
        var now=Instant.now();
        require(p.paidAt()==null || !p.paidAt().isAfter(now));
        var existing=db.queryForList("select * from khata_payments where client_id=?",p.clientId());
        if (!existing.isEmpty()) {
            var old=existing.get(0);
            if (!user.getId().equals(old.get("user_id")) || !kind.equals(old.get("type")) ||
                !Objects.equals(reverse,old.get("reverses_payment_id")) || !Objects.equals(p.entryId(),old.get("entry_id")) ||
                !method.equals(old.get("method")) || number(old,"amount_paise")!=p.amount())
                throw new ResponseStatusException(CONFLICT);
            return result(old.get("id"),number(old,"remaining_paise"));
        }
        var entries=db.queryForList("""
            select id,amount_paise,paid_paise from khata_entries where added_by=? and owner_admin_id=?
            and deleted_at is null order by occurred_at,created_at,id for update
            """,user.getId(),user.getParentAdminId());
        long total=0,due=0,available=0;
        boolean matched=p.entryId()==null;
        for (var row:entries) {
            long amount=number(row,"amount_paise"),left=amount-number(row,"paid_paise");
            total=Math.addExact(total,amount);
            due=Math.addExact(due,left);
            if (p.entryId()==null || p.entryId().equals(row.get("id"))) {available+=left;matched=true;}
        }
        if (!matched) throw new ResponseStatusException(NOT_FOUND);
        if (p.amount()<=0 || (!undo && p.amount()>available))
            return ResponseEntity.badRequest().body(Map.of("remainingPaise",available));
        var allocations=new ArrayList<Allocation>();
        if (undo) {
            if (!db.queryForList("select id from khata_payments where reverses_payment_id=?",reverse).isEmpty())
                throw new ResponseStatusException(CONFLICT);
            for (var a:db.queryForList("select entry_id,amount_paise from khata_payment_allocations where payment_id=?",reverse))
                allocations.add(new Allocation((UUID)a.get("entry_id"),number(a,"amount_paise")));
        } else {
            long rest=p.amount();
            for (var row:entries) {
                if (rest==0) break;
                UUID entry=(UUID)row.get("id");
                if (p.entryId()!=null && !entry.equals(p.entryId())) continue;
                long part=Math.min(rest,number(row,"amount_paise")-number(row,"paid_paise"));
                if (part>0) allocations.add(new Allocation(entry,part));
                rest-=part;
            }
        }
        require(allocations.stream().mapToLong(Allocation::amount).sum()==p.amount());
        UUID id=UUID.randomUUID();
        long remaining=undo?due+p.amount():due-p.amount();
        Instant paid=p.paidAt()==null?now:p.paidAt();
        db.update("""
            insert into khata_payments(id,client_id,user_id,owner_admin_id,entry_id,type,amount_paise,method,note,reason,
            reverses_payment_id,paid_at,recorded_by,created_at,remaining_paise) values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            """,id,p.clientId(),user.getId(),user.getParentAdminId(),p.entryId(),kind,p.amount(),method,p.note(),p.reason(),
            reverse,Timestamp.from(paid),actor.getId(),Timestamp.from(now),remaining);
        for (var a:allocations) {
            db.update("insert into khata_payment_allocations(payment_id,entry_id,amount_paise) values(?,?,?)",id,a.entry(),a.amount());
            long delta=undo?-a.amount():a.amount();
            int changed=db.update("""
                update khata_entries set paid_paise=paid_paise+?,
                status=case when paid_paise+?=0 then 'OPEN' when paid_paise+?=amount_paise then 'PAID' else 'PARTIALLY_PAID' end,
                settled_at=case when paid_paise+?=amount_paise then ? else null end,updated_at=?
                where id=? and added_by=? and deleted_at is null
                """,delta,delta,delta,delta,Timestamp.from(now),Timestamp.from(now),a.entry(),user.getId());
            if (changed!=1) throw new ResponseStatusException(CONFLICT);
        }
        audit.record(actor.getId(),"KHATA_"+kind,user.getId(),id.toString(),null);
        String action=undo?"Reversal":kind.equals("WAIVER")?"Waiver":"Payment received";
        notifyUser(user,id,null,action+": "+money(p.amount()),total,remaining,paid);
        return result(id,remaining);
    }

    @PostMapping("/reminders/{userId}")
    public Object remind(Principal principal,@PathVariable UUID userId) {
        var actor=root(principal);
        var user=lock(userId);
        var db=database.db;
        var today=LocalDate.now(IST);
        if (!db.queryForList("select id from khata_outbox where user_id=? and reminder_day=?",userId,today).isEmpty())
            throw new ResponseStatusException(TOO_MANY_REQUESTS);
        var rows=db.queryForList("select amount_paise,paid_paise from khata_entries where added_by=? and deleted_at is null for update",userId);
        long total=0,paid=0;
        for (var row:rows) {total+=number(row,"amount_paise");paid+=number(row,"paid_paise");}
        require(total>paid);
        notifyUser(user,null,today,"Baki reminder",total,total-paid,Instant.now());
        audit.record(actor.getId(),"KHATA_REMINDER",userId,null,null);
        return Map.of("queued",true);
    }

    private void notifyUser(UserEntity user,UUID payment,LocalDate day,String action,long total,long due,Instant date) {
        UUID event=UUID.randomUUID();
        String body=action+". Total baki "+money(total)+", paid "+money(total-due)+", still due "+money(due)+"."
            +(due==0?" Your baki is fully paid. Thank you.":"")+" "+date.atZone(IST).format(DateTimeFormatter.ofPattern("dd MMM uuuu HH:mm 'IST'",Locale.ENGLISH));
        String key="baki:"+(payment==null?event:payment);
        notifications.createOnce(user.getId(),Type.PAYMENT,"Baki update",body,"KHATA:"+user.getId(),key);
        if (payment!=null) notifications.createOnce(user.getParentAdminId(),Type.PAYMENT,"Baki update",body,"KHATA:"+user.getId(),key);
        database.db.update("""
            insert into khata_outbox(id,payment_id,user_id,channel,reminder_day,body,created_at,next_attempt)
            values(?,?,?,'EMAIL',?,?,current_timestamp,current_timestamp)
            """,event,payment,user.getId(),day,body);
    }

    private static String money(long paise) {
        return "₹"+NumberFormat.getNumberInstance(Locale.forLanguageTag("en-IN")).format(BigDecimal.valueOf(paise,2));
    }

    static long number(Map<String,Object> row,String field) {return ((Number)row.get(field)).longValue();}
    private static Object result(Object id,long due) {return Map.of("id",id,"remainingPaise",due);}
    private static void require(boolean valid) {if (!valid) throw new ResponseStatusException(BAD_REQUEST);}
}