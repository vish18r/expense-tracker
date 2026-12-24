package com.expensetracker;

import com.expensetracker.domain.entity.user.*;
import com.expensetracker.domain.repository.user.UserRepository;
import com.expensetracker.core.service.audit.AuditService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.time.*;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import static org.springframework.http.HttpStatus.*;
import static com.expensetracker.domain.entity.user.UserRole.*;

@RestController
@RequestMapping("/api/khata")
@RequiredArgsConstructor
@Transactional
public class KhataController {
    private final UserRepository users;
    private ShopQueries db;
    @org.springframework.beans.factory.annotation.Autowired
    void configureDatabase(javax.sql.DataSource source) { db=new ShopQueries(source); }
    private final AuditService audit;
    private static final ZoneId IST=ZoneId.of("Asia/Kolkata");
    private static final String FIELDS="client_id,owner_admin_id,added_by,party_name,item_name,amount_paise,note,occurred_at,created_at,updated_at,deleted_at,deleted_reason,revision";

    private UserEntity actor(Principal principal,boolean manage) {
        var u=com.expensetracker.config.JwtAuthenticationFilter.verifiedRead(principal)
                .orElseGet(() -> users.findByEmailIgnoreCase(principal.getName()).orElseThrow());
        if (u.getRole()!=SUPER_ADMIN && u.getRole()!=ADMIN && (manage || u.getRole()!=GENERAL_USER))
            throw new ResponseStatusException(FORBIDDEN);
        return u;
    }

    record Entry(@NotNull UUID clientId,@Size(max=120) String partyName,
            @Size(max=120) String itemName,@Positive @Max(999999999999L) long amountPaise,
            @Size(max=500) String note, @PastOrPresent Instant occurredAt, @Size(max=250) String reason, LocalDate dueDate) {}

    // Party and item names are optional; the columns stay NOT NULL, so a missing value is stored as an empty string.
    private static String textOrEmpty(String value) {
        return value == null ? "" : value.trim();
    }

    @PostMapping
    public Object add(Principal p,@Valid @RequestBody Entry input) {
        var user=actor(p,false);
        if (user.getRole()!=GENERAL_USER || user.getParentAdminId()==null) throw new ResponseStatusException(FORBIDDEN);
        db.queryForObject("select id from users where id=? for update",UUID.class,user.getId());
        var found=db.queryForList("select id from khata_entries where added_by=? and client_id=?",user.getId(),input.clientId());
        if (!found.isEmpty()) return found.get(0);
        var now=java.sql.Timestamp.from(Instant.now());
        var id=UUID.randomUUID();
        db.update("insert into khata_entries(id,"+FIELDS+") values(?,?,?,?,?,?,?,?,?,?,?,null,null,0)",
                id,input.clientId(),user.getParentAdminId(),user.getId(),textOrEmpty(input.partyName()),textOrEmpty(input.itemName()),
                input.amountPaise(),input.note(),input.occurredAt()==null?now:java.sql.Timestamp.from(input.occurredAt()),now,now);
        if (input.dueDate()!=null) db.update("update khata_entries set due_date=? where id=?",input.dueDate(),id);
        audit.record(user.getId(),"KHATA_CREATE",user.getId(),id.toString(),null);
        return Map.of("id",id);
    }

    private record Filter(String sql,List<Object> args) {}
    private Filter filter(UserEntity user,Map<String,String> query) {
        var args=new ArrayList<Object>();
        String sql=" from khata_entries where 1=1";
        if (user.getRole()==GENERAL_USER) { sql+=" and added_by=?"; args.add(user.getId()); }
        if (user.getRole()==ADMIN) { sql+=" and owner_admin_id=? and added_by in (select id from users where created_by=? and parent_admin_id=? and role='GENERAL_USER')"; args.addAll(List.of(user.getId(),user.getId(),user.getId())); }
        if (!"true".equals(query.get("deleted"))) sql+=" and deleted_at is null";
        if (query.containsKey("user")) { sql+=" and added_by=?"; args.add(UUID.fromString(query.get("user"))); }
        if (query.containsKey("from")) { sql+=" and occurred_at>=?"; args.add(start(query.get("from"),0)); }
        if (query.containsKey("to")) { sql+=" and occurred_at<?"; args.add(start(query.get("to"),1)); }
        for (String key: List.of("min","max")) if (query.containsKey(key)) {
            sql+=" and amount_paise"+(key.equals("min")?">=":"<=")+"?";
            args.add(new java.math.BigDecimal(query.get(key)).movePointRight(2).longValueExact());
        }
        for (String key:List.of("party","item","q")) if (!query.getOrDefault(key,"").isBlank()) {
            String field=key.equals("q")?"concat_ws(' ',party_name,item_name,note,cast(amount_paise/100.0 as decimal(18,2)),cast(occurred_at at time zone 'Asia/Kolkata' as date))":key+"_name";
            sql+=" and lower("+field+") like ?";
            args.add("%"+query.get(key).toLowerCase(Locale.ROOT)+"%");
        }
        return new Filter(sql,args);
    }
    private java.sql.Timestamp start(String value,int plus) { return java.sql.Timestamp.from(LocalDate.parse(value).plusDays(plus).atStartOfDay(IST).toInstant()); }

    @ExceptionHandler({IllegalArgumentException.class,DateTimeException.class,ArithmeticException.class})
    @ResponseStatus(BAD_REQUEST)
    void invalidFilter() {}

    @GetMapping
    public Object list(Principal p,@RequestParam Map<String,String> query,@RequestParam(defaultValue="0") int page) {
        var f=filter(actor(p,false),query);
        f.args.add(Math.max(0,page)*500L);
        return db.queryForList("select *"+f.sql+" order by occurred_at desc,id limit 500 offset ?",f.args.toArray());
    }

    @GetMapping("/summary")
    public Object summary(Principal p,@RequestParam Map<String,String> query) {
        var f=filter(actor(p,false),query);
        var totals=db.queryForMap("select count(*) as entries,coalesce(sum(amount_paise),0) as total"+f.sql+" and deleted_at is null",f.args.toArray());
        for (String field:List.of("added_by","party_name","item_name","cast(occurred_at at time zone 'Asia/Kolkata' as date)")) {
            totals.put(field.startsWith("cast")?"days":field,db.queryForList("select "+field+" as label,sum(amount_paise) as total"+f.sql+
                " and deleted_at is null group by "+field+" order by total desc limit 500",f.args.toArray()));
        }
        return totals;
    }

    @GetMapping(value="/export.csv",produces="text/csv")
    public String export(Principal p,@RequestParam Map<String,String> query) {
        var f=filter(actor(p,true),query);
        var out=new StringBuilder("Party,Item,Amount (INR),Note,Time (IST),User,Status\r\n");
        db.query("select *"+f.sql+" order by occurred_at desc,id",(org.springframework.jdbc.core.RowCallbackHandler) row -> {
            for (String key:List.of("party_name","item_name","amount_paise","note","occurred_at","added_by","deleted_at")) {
                String value=switch(key) {
                    case "amount_paise" -> java.math.BigDecimal.valueOf(row.getLong(key),2).toPlainString();
                    case "occurred_at" -> row.getTimestamp(key).toInstant().atZone(IST).toLocalDateTime().toString();
                    case "deleted_at" -> row.getObject(key)==null?"Active":"Deleted";
                    default -> Objects.toString(row.getString(key),"");
                };
                if (value.stripLeading().matches("(?s)^[=+@-].*")) value="'"+value;
                out.append('"').append(value.replace("\"","\"\"")).append('"').append(key.equals("deleted_at")?"\r\n":",");
            }
        },f.args.toArray());
        return out.toString();
    }

    private UUID scoped(UserEntity user,UUID id) {
        var f=filter(user,Map.of("deleted","true"));
        f.args.add(id);
        return db.queryForList("select added_by"+f.sql+" and id=? for update",UUID.class,f.args.toArray())
                .stream().findFirst().orElseThrow(()->new ResponseStatusException(NOT_FOUND));
    }

    @GetMapping("/{id}/history")
    public Object history(Principal p,@PathVariable UUID id,@RequestParam(defaultValue="0") int page) {
        scoped(actor(p,true),id);
        return db.queryForList("select * from khata_entry_revisions where entry_id=? order by revision desc limit 100 offset ?",id,Math.max(0,page)*100L);
    }

    @PutMapping("/{id}")
    public void edit(Principal p,@PathVariable UUID id,@Valid @RequestBody Entry input) {
        revise(p,id,"EDIT",input.reason(),input);
    }
    record Reason(@NotBlank @Size(max=250) String reason) {}
    @DeleteMapping("/{id}")
    public void remove(Principal p,@PathVariable UUID id,@Valid @RequestBody Reason body) {
        revise(p,id,"DELETE",body.reason(),null);
    }
    @PostMapping("/{id}/restore")
    public void restore(Principal p,@PathVariable UUID id,@Valid @RequestBody Reason body) {
        revise(p,id,"RESTORE",body.reason(),null);
    }
    private void revise(Principal p,UUID id,String action,String reason,Entry input) {
        var user=actor(p,true);
        var addedBy=scoped(user,id);
        long paid=db.queryForObject("select paid_paise from khata_entries where id=?",Long.class,id);
        if (paid>0 && (input==null || input.amountPaise()<paid ||
                (user.getRole()!=SUPER_ADMIN && input.amountPaise()!=db.queryForObject("select amount_paise from khata_entries where id=?",Long.class,id))))
            throw new ResponseStatusException(BAD_REQUEST);
        if (reason==null || reason.isBlank()) throw new ResponseStatusException(BAD_REQUEST);
        var now=java.sql.Timestamp.from(Instant.now());
        int saved=db.update("insert into khata_entry_revisions(id,entry_id,actor_id,action,reason,changed_at,"+FIELDS+
            ") select ?,id,?,?,?,?,"+FIELDS+" from khata_entries where id=? and deleted_at is "+
            (action.equals("RESTORE")?"not null":"null"),UUID.randomUUID(),user.getId(),action,reason,now,id);
        if (saved!=1) throw new ResponseStatusException(CONFLICT);
        String update="update khata_entries set revision=revision+1,updated_at=?,";
        if (input!=null) db.update(update+"party_name=?,item_name=?,amount_paise=?,note=?,due_date=coalesce(?,due_date),status=?,settled_at=case when ? then coalesce(settled_at,?) else null end where id=?",
            now,textOrEmpty(input.partyName()),textOrEmpty(input.itemName()),input.amountPaise(),input.note(),input.dueDate(),
            paid==0?"OPEN":paid==input.amountPaise()?"PAID":"PARTIALLY_PAID",paid==input.amountPaise(),now,id);
        else db.update(update+"deleted_at=?,deleted_reason=? where id=?",now,action.equals("DELETE")?now:null,
            action.equals("DELETE")?reason:null,id);
        audit.record(user.getId(),"KHATA_"+action,addedBy,id.toString(),null);
    }
}