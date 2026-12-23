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

import org.springframework.http.ResponseEntity;
import java.nio.charset.StandardCharsets;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
@Transactional(readOnly=true,isolation=org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
public class BakiLedger {
    private final BakiDatabase database;
    private final UserRepository users;

    private UserEntity actor(Principal p) {
        return com.expensetracker.config.JwtAuthenticationFilter.verifiedRead(p)
                .orElseGet(() -> users.findByEmailIgnoreCase(p.getName()).orElseThrow());
    }

    private static String metrics(boolean single) {
        return """
        select u.id,trim(concat(u.first_name,' ',u.last_name)) as name,u.shop_name,u.parent_admin_id,
        coalesce(k.total,0) as total,coalesce(k.paid,0) as paid,coalesce(k.total-k.paid,0) as due,
        coalesce(k.late,0) as overdue,
        case when coalesce(k.paid,0)=0 then 'OPEN' when k.paid=k.total then 'PAID' else 'PARTIALLY_PAID' end as status,
        coalesce(p.received,0) as received,coalesce(p.waived,0) as waived,p.last_payment,o.last_reminder,o.failed
        from users u
        left join (select added_by,owner_admin_id,sum(amount_paise) as total,sum(paid_paise) as paid,
            max(case when due_date<? and amount_paise>paid_paise then 1 else 0 end) as late
            from khata_entries where deleted_at is null %s group by added_by,owner_admin_id) k
            on k.added_by=u.id and k.owner_admin_id=u.parent_admin_id
        left join (select a.user_id,max(case when a.type='PAYMENT' then a.paid_at end) as last_payment,
            sum(case when a.type='PAYMENT' then a.amount_paise else 0 end) as received,
            sum(case when a.type='WAIVER' then a.amount_paise else 0 end) as waived
            from khata_payments a left join khata_payments r on r.reverses_payment_id=a.id
            where r.id is null %s group by a.user_id) p on p.user_id=u.id
        left join (select user_id,max(case when reminder_day is not null then created_at end) as last_reminder,
            max(case when sent_at is null and attempts>0 then 1 else 0 end) as failed
            from khata_outbox %s group by user_id) o on o.user_id=u.id
        where u.role='GENERAL_USER'
        """.formatted(single ? "and added_by=? and owner_admin_id=?" : "",
                      single ? "and a.user_id=?" : "", single ? "where user_id=?" : "");
    }

    @GetMapping("/me/ledger")
    public Object mine(Principal p,@RequestParam(defaultValue="0") int page) {
        var member=actor(p);
        if (member.getRole()!=GENERAL_USER) throw new ResponseStatusException(FORBIDDEN);
        return read(member,member.getId(),page);
    }

    @GetMapping("/users/{id}/ledger")
    public Object other(Principal p,@PathVariable UUID id,@RequestParam(defaultValue="0") int page) {
        var viewer=actor(p);
        if (viewer.getRole()!=SUPER_ADMIN && viewer.getRole()!=ADMIN) throw new ResponseStatusException(NOT_FOUND);
        return read(viewer,id,page);
    }

    private Object read(UserEntity viewer,UUID id,int page) {
        var member=viewer.getId().equals(id) ? viewer : users.findById(id).orElseThrow(()->new ResponseStatusException(NOT_FOUND));
        UUID owner=member.getParentAdminId();
        if (member.getRole()!=GENERAL_USER || (viewer.getRole()==ADMIN &&
            (!viewer.getId().equals(owner) || !viewer.getId().equals(member.getCreatedBy()))))
            throw new ResponseStatusException(NOT_FOUND);
        var db=database.db;
        var balance=db.queryForMap(metrics(true)+" and u.id=?",LocalDate.now(BakiPayments.IST),id,owner,id,id,id);
        if (viewer.getRole()!=SUPER_ADMIN) balance.remove("failed");
        long offset=Math.max(page,0)*50L;
        var entries=db.queryForList("""
            select id,party_name,item_name,amount_paise,paid_paise,status,due_date,settled_at,occurred_at
            from khata_entries where added_by=? and owner_admin_id=? and deleted_at is null
            order by occurred_at desc,id limit 50 offset ?
            """,id,owner,offset);
        var payments=db.queryForList("""
            select p.id,p.paid_at,p.amount_paise,p.method,p.type,p.reason,p.reverses_payment_id,
            concat(u.first_name,' ',u.last_name) as recorder,r.reason as reversed_reason
            from khata_payments p join users u on u.id=p.recorded_by
            left join khata_payments r on r.reverses_payment_id=p.id
            where p.user_id=? and p.owner_admin_id=? order by p.paid_at desc,p.created_at desc,p.id limit 50 offset ?
            """,id,owner,offset);
        return Map.of("balance",balance,"entries",entries,"payments",payments,"page",page);
    }

    @GetMapping("/khata/tracker")
    public Object tracker(Principal p,@RequestParam Map<String,String> filters,@RequestParam(defaultValue="0") int page) {
        return report(actor(p),filters,page,false);
    }

    @GetMapping("/khata/tracker/export.csv")
    public Object export(Principal p,@RequestParam Map<String,String> filters) {
        return report(actor(p),filters,0,true);
    }

    private Object report(UserEntity viewer,Map<String,String> filters,int page,boolean csv) {
        if (viewer.getRole()!=SUPER_ADMIN && viewer.getRole()!=ADMIN) throw new ResponseStatusException(FORBIDDEN);
        var args=new ArrayList<Object>();
        args.add(LocalDate.now(BakiPayments.IST));
        String sql=metrics(false);
        if (viewer.getRole()==ADMIN) {
            sql+=" and u.parent_admin_id=? and u.created_by=?";
            args.add(viewer.getId()); args.add(viewer.getId());
        }
        String admin=filters.getOrDefault("admin","");
        if (!admin.isBlank()) {
            if (viewer.getRole()==ADMIN && !admin.equals(viewer.getId().toString())) throw new ResponseStatusException(NOT_FOUND);
            sql+=" and u.parent_admin_id=?";
            try {args.add(UUID.fromString(admin));} catch (IllegalArgumentException ex) {throw new ResponseStatusException(BAD_REQUEST);}
        }
        if (!filters.getOrDefault("q","").isBlank()) {
            sql+=" and lower(concat_ws(' ',u.first_name,u.last_name,u.phone_number,u.email)) like ?";
            args.add("%"+filters.get("q").strip().toLowerCase(Locale.ROOT)+"%");
        }
        if (!filters.getOrDefault("shop","").isBlank()) {
            sql+=" and lower(u.shop_name) like ?";
            args.add("%"+filters.get("shop").strip().toLowerCase(Locale.ROOT)+"%");
        }
        sql=" from ("+sql+") b where 1=1";
        if (!filters.getOrDefault("status","").isBlank()) {sql+=" and status=?";args.add(filters.get("status"));}
        if ("true".equals(filters.get("overdue"))) sql+=" and overdue=1";
        String order=switch(filters.getOrDefault("sort","due")) {
            case "name" -> "lower(name)";
            case "lastPayment" -> "last_payment desc nulls last";
            default -> "due desc";
        };
        var db=database.db;
        String columns=viewer.getRole()==SUPER_ADMIN?"b.*":"id,name,shop_name,parent_admin_id,total,paid,due,overdue,status,received,waived,last_payment,last_reminder";
        // Window totals cover the filtered set before pagination, sharing the ledger scan.
        if (!csv) columns+="""
            ,count(*) over() as all_members,sum(total) over() as all_total,
            sum(received) over() as all_received,sum(waived) over() as all_waived,
            sum(due) over() as all_due,count(case when due>0 then 1 end) over() as all_owing,
            sum(overdue) over() as all_overdue
            """;
        var rows=db.queryForList("select "+columns+sql+" order by "+order+",id"+(csv?"":" limit 50 offset "+Math.max(0,page)*50L),args.toArray());
        if (csv) {
            StringBuilder text=new StringBuilder("Name,Shop,Total paise,Paid paise,Received paise,Waived paise,Due paise,Status,Overdue,Last payment,Last reminder\r\n");
            for (var r:rows) {
                var line=new StringJoiner(",");
                for (String key:List.of("name","shop_name","total","paid","received","waived","due","status","overdue","last_payment","last_reminder")) {
                    String value=Objects.toString(r.get(key),"");
                    if (value.stripLeading().matches("(?s)^[=+@-].*")) value="'"+value;
                    line.add("\""+value.replace("\"","\"\"")+"\"");
                }
                text.append(line).append("\r\n");
            }
            return ResponseEntity.ok().header("Content-Type","text/csv; charset=UTF-8")
                .header("Content-Disposition","attachment; filename=baki.csv").body(text.toString().getBytes(StandardCharsets.UTF_8));
        }
        Map<String,Object> summary=new LinkedHashMap<>();
        if (!rows.isEmpty()) {
            for (var row:rows) {
                for (String key:List.of("members","total","received","waived","due","owing","overdue")) {
                    summary.put(key,row.remove("all_"+key));
                }
            }
        } else {
            // A page beyond the end still needs the totals for earlier pages.
            summary=db.queryForMap("""
            select count(*) as members,coalesce(sum(total),0) as total,coalesce(sum(received),0) as received,
            coalesce(sum(waived),0) as waived,coalesce(sum(due),0) as due,
            count(case when due>0 then 1 end) as owing,coalesce(sum(overdue),0) as overdue
            """+sql,args.toArray());
        }
        return Map.of("summary",summary,"rows",rows,"page",Math.max(0,page));
    }
}