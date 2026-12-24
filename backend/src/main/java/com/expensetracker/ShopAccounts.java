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
import com.expensetracker.common.util.RateLimiter;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
@Transactional
public class ShopAccounts {
    private final UserRepository users;
    private final AuditService audit;
    private final ShopMail mail;
    private final KhataController khata;
    private final RateLimiter limiter;
    private ShopQueries db;
    @org.springframework.beans.factory.annotation.Autowired
    void configureDatabase(javax.sql.DataSource source) { db=new ShopQueries(source); }
    private final java.security.SecureRandom random = new java.security.SecureRandom();

    private UserEntity manager(Principal p) {
        var actor = users.findByEmailIgnoreCase(p.getName()).orElseThrow();
        if (actor.getRole()!=ADMIN && actor.getRole()!=SUPER_ADMIN) throw new ResponseStatusException(FORBIDDEN);
        return actor;
    }

    private UserEntity target(UserEntity actor, UUID id) {
        return users.findById(id).filter(u -> actor.getRole()==SUPER_ADMIN ||
            u.getRole()==GENERAL_USER && actor.getId().equals(u.getParentAdminId()) && actor.getId().equals(u.getCreatedBy()))
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND));
    }

    @PostMapping("/auth/logout")
    public void logout(Principal p) { users.findByEmailIgnoreCase(p.getName()).orElseThrow().revokeSessions(); }

    record Invite(@NotBlank @Size(max=80) String firstName, @NotBlank @Size(max=80) String lastName,
        @NotBlank @Email @Size(max=254) String email, @NotNull @Pattern(regexp="[6-9][0-9]{9}") String mobile,
        UUID parentAdminId, @Size(max=120) String shopName) {}

    @PostMapping("/users")
    public Object create(Principal p, @Valid @RequestBody Invite input) {
        var actor = manager(p);
        var owner = actor;
        if (input.parentAdminId()!=null && !actor.getId().equals(input.parentAdminId())) {
            if (actor.getRole()!=SUPER_ADMIN) throw new ResponseStatusException(NOT_FOUND);
            owner = users.findById(input.parentAdminId()).filter(u -> u.getRole()==ADMIN && u.isEnabled())
                    .orElseThrow(() -> new ResponseStatusException(NOT_FOUND));
        }
        if (users.findByEmailIgnoreCase(input.email()).isPresent() || users.findByPhoneNumber(input.mobile()).isPresent())
            throw new ResponseStatusException(CONFLICT);
        String shop = owner.getShopName();
        if (shop==null || shop.isBlank()) shop = owner.getRole()==SUPER_ADMIN && input.shopName()!=null
                ? input.shopName() : owner.getFirstName()+" Shop";
        var user = UserEntity.builder().role(GENERAL_USER).parentAdminId(owner.getId()).createdBy(actor.getId())
            .shopName(shop).firstName(input.firstName().trim()).lastName(input.lastName().trim())
            .email(input.email().toLowerCase(Locale.ROOT)).phoneNumber(input.mobile()).verified(true).build();
        return issue(actor,user,false);
    }

    private Object issue(UserEntity actor, UserEntity user, boolean reset) {
        if (!limiter.allow("invite:"+actor.getId(),20,Duration.ofMinutes(10))) throw new ResponseStatusException(TOO_MANY_REQUESTS);
        byte[] bytes = new byte[9];
        String password;
        do {
            random.nextBytes(bytes);
            password = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        } while (!password.matches(".*[0-9].*") || !password.matches(".*[A-Za-z].*"));
        user.setPasswordHash(new BCryptPasswordEncoder().encode(password));
        user.setMustChangePassword(true);
        user.setTempPasswordExpiresAt(Instant.now().plus(Duration.ofHours(72)));
        user.setFailedLoginAttempts(0);
        user.setLockedUntil(null);
        user.revokeSessions();
        users.saveAndFlush(user);
        audit.record(actor.getId(),reset?"PASSWORD_RESET":"USER_CREATED",user.getId(),null,null);
        boolean sent=mail.send(user,password,reset);
        if (!sent) {
            // Keep newly created accounts for retry. A failed reset must not revoke working credentials.
            if (reset) org.springframework.transaction.interceptor.TransactionAspectSupport
                    .currentTransactionStatus().setRollbackOnly();
            return Map.of("id",user.getId(),"sent",false,"emailError",mail.canInvite()?"DELIVERY_FAILED":"NOT_CONFIGURED",
                    "passwordUnchanged",reset);
        }
        return Map.of("id",user.getId(),"sent",true);
    }

    @PostMapping("/users/{id}/{action:reset-password|disable|enable}")
    public Object update(Principal p,@PathVariable UUID id,@PathVariable String action) {
        var actor=manager(p);
        var u=target(actor,id);
        if (u.getRole()==SUPER_ADMIN) throw new ResponseStatusException(FORBIDDEN);
        if (action.equals("reset-password")) return issue(actor,u,true);
        u.setEnabled(action.equals("enable"));
        u.setDisabledAt(u.isEnabled()?null:Instant.now());
        if (!u.isEnabled()) u.revokeSessions();
        audit.record(actor.getId(),u.isEnabled()?"USER_ENABLED":"USER_DISABLED",id,null,null);
        return Map.of("enabled",u.isEnabled());
    }

    @GetMapping("/users/{id}/audit")
    public Object trail(Principal p,@PathVariable UUID id,@RequestParam(defaultValue="0") int page) {
        target(manager(p),id);
        return db.queryForList("select actor_id,action,occurred_at from audit_log where target_id=? order by occurred_at desc limit 100 offset ?",id,Math.max(0,page)*100L);
    }

    @GetMapping({"/users","/admin/admins"})
    public Object list(Principal p, jakarta.servlet.http.HttpServletRequest request,
            @RequestParam(defaultValue="") String q,@RequestParam(required=false) UUID parent,@RequestParam(defaultValue="false") boolean general,
            @RequestParam(defaultValue="0") int page) {
        var actor=manager(p);
        boolean admins=request.getRequestURI().endsWith("/admins");
        if (admins && actor.getRole()!=SUPER_ADMIN) throw new ResponseStatusException(FORBIDDEN);
        var args=new ArrayList<Object>();
        String where=admins?" where u.role='ADMIN'":" where 1=1";
        if (general) where+=" and u.role='GENERAL_USER'";
        if (actor.getRole()==ADMIN) {
            where+=" and u.created_by=?";
            args.add(actor.getId());
        }
        if (actor.getRole()==ADMIN || parent!=null) {
            where+=" and u.parent_admin_id=? and u.role='GENERAL_USER'";
            args.add(actor.getRole()==ADMIN?actor.getId():parent);
        }
        if (!q.isBlank()) {
            where+=" and lower(concat_ws(' ',first_name,last_name,email,phone_number,shop_name)) like ?";
            args.add("%"+q.toLowerCase(Locale.ROOT)+"%");
        }
        args.add(Math.max(0,page)*100L);
        return db.queryForList("""
            select id,first_name,last_name,email,phone_number,shop_name,role,enabled,must_change_password,last_login_at,parent_admin_id,
            (select count(*) from users c where c.parent_admin_id=u.id) as members,
            (select count(*) from khata_entries k where k.deleted_at is null and
                (k.added_by=u.id or k.owner_admin_id=u.id)) as entries from users u
            """+where+" order by u.created_at desc,u.id limit 100 offset ?",args.toArray());
    }

    @GetMapping("/admin/overview")
    public Object overview(Principal p) {
        if (manager(p).getRole()!=SUPER_ADMIN) throw new ResponseStatusException(FORBIDDEN);
        var today=LocalDate.now(ZoneId.of("Asia/Kolkata"));
        var start=today.minusDays(29).atStartOfDay(ZoneId.of("Asia/Kolkata"));
        var stats=db.queryForMap("""
            select count(*) as total,count(case when role='ADMIN' then 1 end) as admins,
            count(case when role='GENERAL_USER' then 1 end) as members,
            count(case when not enabled then 1 end) as disabled,
            count(case when last_login_at>=? then 1 end) as active,
            count(case when created_at>=? then 1 end) as registrations from users
            """,java.sql.Timestamp.from(Instant.now().minus(Duration.ofDays(7))),java.sql.Timestamp.from(today.with(DayOfWeek.MONDAY).atStartOfDay(start.getZone()).toInstant()));
        stats.put("days",db.queryForList("select cast(created_at at time zone 'Asia/Kolkata' as date) as day_key,count(*) as registrations from users where created_at>=? group by cast(created_at at time zone 'Asia/Kolkata' as date) order by 1",java.sql.Timestamp.from(start.toInstant())));
        return stats;
    }

    private static final ZoneId IST=ZoneId.of("Asia/Kolkata");
    private static java.sql.Timestamp midnight(LocalDate date) {
        return java.sql.Timestamp.from(date.atStartOfDay(IST).toInstant());
    }

    private UserEntity viewed(Principal p, UUID id, String action, UserRole required) {
        var caller=users.findByEmailIgnoreCase(p.getName()).orElseThrow();
        if (caller.getRole()!=SUPER_ADMIN && caller.getRole()!=ADMIN)
            throw new ResponseStatusException(NOT_FOUND);
        var person=target(caller,id);
        if (required!=null && caller.getRole()!=SUPER_ADMIN && person.getRole()!=required) throw new ResponseStatusException(NOT_FOUND);
        if (!id.equals(caller.getId())) audit.record(caller.getId(),action,id,null,null);
        return person;
    }

    @GetMapping("/users/{id}")
    public Object profile(Principal p,@PathVariable UUID id) {
        var person=viewed(p,id,"VIEW_PROFILE",null);
        String column=person.getRole()==ADMIN?"owner_admin_id":"added_by";
        return db.queryForMap("""
            select id,first_name,last_name,shop_name,role,enabled,must_change_password,last_login_at,
            (select count(*) from khata_entries where deleted_at is null and
            """+column+"=?) as entries from users where id=?",id,id);
    }

    @GetMapping("/users/{id}/khata")
    public Object entries(Principal p,@PathVariable UUID id,@RequestParam Map<String,String> query,
                          @RequestParam(defaultValue="0") int page) {
        viewed(p,id,"VIEW_KHATA",GENERAL_USER);
        var scoped=new HashMap<>(query);
        scoped.put("user",id.toString());
        return khata.list(p,scoped,page);
    }

    @GetMapping("/users/{id}/dashboard")
    public Object dashboard(Principal p,@PathVariable UUID id,@RequestParam(required=false) LocalDate from,
                            @RequestParam(required=false) LocalDate to) {
        viewed(p,id,"VIEW_DASHBOARD",GENERAL_USER);
        return metrics(id,false,from,to);
    }

    @GetMapping("/me/dashboard")
    public Object own(Principal p,@RequestParam(required=false) LocalDate from,@RequestParam(required=false) LocalDate to) {
        var user=users.findByEmailIgnoreCase(p.getName()).orElseThrow();
        if(user.getRole()!=GENERAL_USER) throw new ResponseStatusException(NOT_FOUND);
        return metrics(user.getId(),false,from,to);
    }

    private Map<String,Object> metrics(UUID id,boolean shop,LocalDate from,LocalDate to) {
        if(from!=null && to!=null && from.isAfter(to)) throw new ResponseStatusException(BAD_REQUEST);
        var day=LocalDate.now(IST);
        String scope=" from khata_entries where deleted_at is null and "+(shop?"owner_admin_id":"added_by")+"=?";
        List<Object> params=new ArrayList<>();
        params.add(id);
        if(from!=null){scope+=" and occurred_at>=?";params.add(midnight(from));}
        if(to!=null){scope+=" and occurred_at<?";params.add(midnight(to.plusDays(1)));}
        var monday=day.with(DayOfWeek.MONDAY);
        var month=day.withDayOfMonth(1);
        List<Object> boundaries=new ArrayList<>(List.of(midnight(day),midnight(day.plusDays(1)),
            midnight(monday),midnight(monday.plusWeeks(1)),midnight(month),midnight(month.plusMonths(1))));
        boundaries.addAll(params);
        var data=db.queryForMap("""
            select count(*) as entries,coalesce(sum(amount_paise),0) as total,
            coalesce(sum(case when occurred_at>=? and occurred_at<? then amount_paise else 0 end),0) as today,
            coalesce(sum(case when occurred_at>=? and occurred_at<? then amount_paise else 0 end),0) as week,
            coalesce(sum(case when occurred_at>=? and occurred_at<? then amount_paise else 0 end),0) as "month"
            """+scope,boundaries.toArray());
        if (!shop) {
            String date="cast(occurred_at at time zone 'Asia/Kolkata' as date)";
            for(String field:List.of(date,"party_name","item_name")){
                boolean daily=field.equals(date);
                data.put(daily?"days":field,db.queryForList("select "+field+" as label,sum(amount_paise) as total"+
                    scope+" group by "+field+" order by "+(daily?"label desc limit 14":"total desc,label limit 10"),params.toArray()));
            }
        }
        return data;
    }

    @GetMapping("/admin/admins/{id}/dashboard")
    public Object shop(Principal p,@PathVariable UUID id,@RequestParam(defaultValue="0") int page) {
        var admin=viewed(p,id,"VIEW_SHOP",ADMIN);
        var data=metrics(id,true,null,null);
        data.put("shop_name",admin.getShopName());
        data.put("members",db.queryForObject("select count(*) from users where parent_admin_id=? and role='GENERAL_USER'",Long.class,id));
        long offset=Math.max(0,page)*50L;
        data.put("ranking",db.queryForList("""
            select u.id,u.first_name,u.last_name,coalesce(sum(k.amount_paise),0) as total,count(k.id) as entries
            from users u left join khata_entries k on k.added_by=u.id and k.owner_admin_id=u.parent_admin_id and k.deleted_at is null
            where u.parent_admin_id=? and u.role='GENERAL_USER'
            group by u.id,u.first_name,u.last_name order by total desc,u.id limit 50 offset ?
            """,id,offset));
        data.put("recent",db.queryForList("""
            select updated_at,party_name,item_name,deleted_at,revision from khata_entries
            where owner_admin_id=? order by updated_at desc,id limit 10
            """,id));
        data.put("trail",db.queryForList("""
            select action,occurred_at,actor_id,target_id from audit_log where actor_id=? or target_id=?
            order by occurred_at desc,id limit 50 offset ?
            """,id,id,offset));
        return data;
    }
}
