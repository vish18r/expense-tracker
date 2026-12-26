package com.expensetracker.core.service.collection;

import static com.expensetracker.core.service.collection.CollectionQueries.*;

import com.expensetracker.core.service.audit.AuditService;
import com.expensetracker.domain.entity.collection.*;
import com.expensetracker.domain.entity.user.*;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.*;
import java.util.*;
import java.util.function.Function;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional(readOnly=true)
public class DailyIncomeService {
    private static final int PAGE=500;
    private static final Set<String> BUILT_INS=Set.of("CASH","UPI","CARD","BANK_TRANSFER","CREDIT_RECEIVED","OTHER");
    private final EntityManager em;
    private final NamedParameterJdbcTemplate sql;
    private final CollectionQueries reports;
    private final CollectionAdmin history;
    private final AuditService audit;

    public DailyIncomeService(EntityManager em,NamedParameterJdbcTemplate sql,CollectionQueries reports,
                              CollectionAdmin history,AuditService audit){
        this.em=em;
        this.sql=sql;
        this.reports=reports;
        this.history=history;
        this.audit=audit;
    }

    public record Item(@NotNull UUID clientId,@NotBlank @Size(max=64) String sourceId,
            @Positive @Max(10000000000L) long amountPaise,@Size(max=500) String note,
            @Size(max=200) String customerName,@NotNull Instant occurredAt,
            Instant createdAt,@NotNull Instant updatedAt,Instant deletedAt,@Size(max=200) String voidReason,boolean expense) {}
    public record Source(@NotNull UUID clientId,@NotBlank @Size(max=60) String name,
            @NotBlank @Size(max=40) String icon,@NotNull @Pattern(regexp="#[a-fA-F0-9]{6}") String color,
            int sort,@NotNull Instant updatedAt,Instant deletedAt) {}
    public record Batch<T>(@NotEmpty @Size(max=500) List<@NotNull @Valid T> items) {}
    public record Page<T>(List<T> items,String nextCursor) {}
    public record View(UUID id, UUID clientId,String sourceId,long amountPaise,String note,String customerName,
            Instant occurredAt,UUID addedBy,String authorName,Instant createdAt,Instant updatedAt,
            Instant deletedAt,String voidReason,String channel,String color,boolean edited,boolean expense) {
        public Entry report(){
            return new Entry(id,addedBy,authorName,sourceId,channel,color,customerName,note,occurredAt,amountPaise,edited,deletedAt!=null);
        }
    }

    private static boolean staff(UserEntity user){return user.getRole()==UserRole.STAFF;}
    private static void forbid(){throw new ResponseStatusException(HttpStatus.FORBIDDEN);}
    private static void checkDay(UserEntity user,Instant time){
        if(staff(user)&&!time.atZone(IST).toLocalDate().equals(LocalDate.now(IST)))forbid();
    }

    // The authenticated actor supplies neither shop membership nor authorship.
    private <T extends IncomeBase> T find(Class<T> type,UUID shop,UUID client){
        return em.createQuery("from "+type.getSimpleName()+" e where e.shopId=:shop and e.clientId=:client",type)
                .setParameter("shop",shop).setParameter("client",client).setLockMode(LockModeType.PESSIMISTIC_WRITE)
                .getResultList().stream().findFirst().orElse(null);
    }
    private void init(IncomeBase row,UserEntity user,UUID shop,UUID client){
        row.setClientId(client);
        row.setShopId(shop);
        row.setUserId(user.getId());
    }
    private void authorize(UserEntity user,DailyIncomeEntity row){
        if(user.getRole()!=UserRole.SUPER_ADMIN&&!user.getId().equals(row.getAddedBy()))forbid();
        checkDay(user,row.getOccurredAt());
    }
    @Transactional
    public int save(UserEntity user,List<Item> items){
        UUID shop=reports.shopId(user);
        int changed=0;
        for(var item:items){
            var row=find(DailyIncomeEntity.class,shop,item.clientId());
            boolean fresh=row==null;
            if(!fresh){
                authorize(user,row);
                if(row.isExpense()!=item.expense())throw new ResponseStatusException(HttpStatus.CONFLICT);
                if(!item.updatedAt().isAfter(row.getUpdatedAt())||row.getDeletedAt()!=null)continue;
            }
            checkDay(user,item.occurredAt());
            if(!BUILT_INS.contains(item.sourceId())){
                UUID source;
                try{source=UUID.fromString(item.sourceId());}catch(IllegalArgumentException ex){throw invalid();}
                if(find(IncomeSourceEntity.class,shop,source)==null)throw invalid();
            }
            if(fresh){
                row=new DailyIncomeEntity();
                init(row,user,shop,item.clientId());
                row.setAddedBy(user.getId());
                row.setExpense(item.expense());
                row.setCreatedAt(item.createdAt()==null?item.updatedAt():item.createdAt());
            }else if(item.deletedAt()==null)row.setEditedAt(item.updatedAt());
            if(fresh||item.deletedAt()==null){
                row.setSourceId(item.sourceId());
                row.setAmountPaise(item.amountPaise());
                row.setOccurredAt(item.occurredAt());
                row.setCustomerName(item.customerName());
                row.setNote(item.note());
            }
            row.setUpdatedAt(item.updatedAt());
            row.setDeletedAt(item.deletedAt());
            if(item.deletedAt()!=null)row.setVoidReason(CollectionAdmin.safeReason(item.voidReason()));
            if(fresh)em.persist(row);
            audit.record(user.getId(),item.deletedAt()!=null?"INCOME_DELETE":fresh?"INCOME_ADD":"INCOME_EDIT",
                    row.getId(),item.deletedAt()!=null?row.getVoidReason():fresh?null:"Manual correction",null);
            changed++;
        }
        em.flush();
        return changed;
    }

    @Transactional
    public int saveSources(UserEntity user,List<Source> items){
        if(staff(user))forbid();
        int changed=0;
        for(var item:items){
            var row=find(IncomeSourceEntity.class,user.getId(),item.clientId());
            boolean fresh=row==null;
            if(fresh){
                row=new IncomeSourceEntity();
                init(row,user,user.getId(),item.clientId());
            }else if(!item.updatedAt().isAfter(row.getUpdatedAt()))continue;
            row.setName(item.name().strip());
            row.setIcon(item.icon());
            row.setColor(item.color());
            row.setSort(item.sort());
            row.setUpdatedAt(item.updatedAt());
            row.setDeletedAt(item.deletedAt());
            if(fresh)em.persist(row);
            audit.record(user.getId(),"INCOME_SOURCE_SAVE",row.getId(),null,null);
            changed++;
        }
        em.flush();
        return changed;
    }

    private static <T> Page<T> page(List<T> rows,Function<T,UUID> key){
        return new Page<>(rows,rows.size()==PAGE?key.apply(rows.get(PAGE-1)).toString():null);
    }
    public Page<Source> sources(UserEntity user,UUID cursor){
        var query=em.createQuery("from IncomeSourceEntity s where s.shopId=:shop "+
                (cursor==null?"":"and s.clientId>:cursor ")+"order by s.clientId",IncomeSourceEntity.class)
                .setParameter("shop",reports.shopId(user)).setMaxResults(PAGE);
        if(cursor!=null)query.setParameter("cursor",cursor);
        return page(query.getResultList().stream().map(s->new Source(s.getClientId(),s.getName(),s.getIcon(),
                s.getColor(),s.getSort(),s.getUpdatedAt(),s.getDeletedAt())).toList(),Source::clientId);
    }

    private static final String TABLE="""
        from daily_income d left join users u on u.id=d.added_by
        left join income_sources s on s.shop_id=d.shop_id and cast(s.client_id as varchar)=d.source_id
        where d.shop_id=:shop
        """;
    private static final String LABEL="coalesce(s.name,replace(d.source_id,'_',' '))";
    private Filter filter(UserEntity user,Map<String,String> p){
        return filter(user,p,false);
    }
    private Filter filter(UserEntity user,Map<String,String> p,boolean ledger){
        Filter f=new Filter();
        if(!ledger)f.where.append(" and d.expense=false");
        f.args.put("shop",reports.shopId(user));
        if(user.getRole()!=UserRole.SUPER_ADMIN)f.add("d.added_by=:actor","actor",user.getId());
        if(staff(user)){
            var start=LocalDate.now(IST).atStartOfDay(IST);
            f.add("d.occurred_at>=:start","start",start.toOffsetDateTime());
            f.add("d.occurred_at<:end","end",start.plusDays(1).toOffsetDateTime());
        }
        reportFilters(f,p,"d.source_id");
        f.search(p,DAY,"(d.amount_paise/100.0)",LABEL,"d.note","d.customer_name","u.first_name","u.last_name",
                "cast(d.added_by as varchar)","'income'");
        f.order=" order by d.occurred_at desc,d.id";
        return f;
    }
    private List<View> rows(Filter f){
        return sql.query("select d.id,d.client_id,d.source_id,d.amount_paise,d.note,d.customer_name,d.occurred_at,d.added_by,"+
                NAME+",d.created_at,d.updated_at,d.deleted_at,d.void_reason,"+LABEL+",s.color,d.edited_at,d.expense "+TABLE+f.where+f.order,
                f.args,(r,n)->new View(r.getObject(1,UUID.class),r.getObject(2,UUID.class),r.getString(3),r.getLong(4),
                r.getString(5),r.getString(6),r.getTimestamp(7).toInstant(),r.getObject(8,UUID.class),r.getString(9),
                r.getTimestamp(10).toInstant(),r.getTimestamp(11).toInstant(),
                r.getTimestamp(12)==null?null:r.getTimestamp(12).toInstant(),r.getString(13),r.getString(14),
                r.getString(15),r.getObject(16)!=null,r.getBoolean(17)));
    }
    public Page<View> pull(UserEntity user,UUID cursor){
        return pull(user,cursor,false);
    }
    public Page<View> pull(UserEntity user,UUID cursor,boolean ledger){
        Filter f=filter(user,Map.of(),ledger);
        if(cursor!=null)f.add("d.client_id>:cursor","cursor",cursor);
        f.order=" order by d.client_id limit 500";
        return page(rows(f),View::clientId);
    }
    public List<View> list(UserEntity user,Map<String,String> params){
        var f=filter(user,params);
        f.where.append(" and d.deleted_at is null");
        f.page(params);
        return rows(f);
    }
    public List<Entry> report(UserEntity user,Map<String,String> params,boolean paged){
        admin(user);
        var f=filter(user,params);
        if(paged)f.page(params);
        return rows(f).stream().map(View::report).toList();
    }
    public Summary summary(UserEntity user,Map<String,String> params){
        admin(user);
        return reports.summarize(user,params,filter(user,params),TABLE,"d.source_id",LABEL,false);
    }
    public String csv(UserEntity user,Map<String,String> params){
        return history.csv(report(user,params,false));
    }

    private DailyIncomeEntity adminRow(UserEntity user,UUID id,boolean lock){
        admin(user);
        var row=em.find(DailyIncomeEntity.class,id,lock?LockModeType.PESSIMISTIC_WRITE:LockModeType.NONE);
        if(row==null||!user.getId().equals(row.getShopId()))throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return row;
    }
    public List<CollectionAdmin.Event> trail(UserEntity user,UUID id,int page){
        adminRow(user,id,false);
        return history.events(id,page,"INCOME");
    }
    @Transactional
    public void remove(UserEntity user,UUID client,String reason){
        var row=find(DailyIncomeEntity.class,reports.shopId(user),client);
        if(row==null)throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        authorize(user,row);
        change(user,row,false,reason,"INCOME_DELETE");
    }
    @Transactional
    public void moderate(UserEntity user,UUID id,boolean restore,String reason){
        change(user,adminRow(user,id,true),restore,reason,restore?"INCOME_RESTORE":"INCOME_VOID");
    }
    private void change(UserEntity user,DailyIncomeEntity row,boolean restore,String reason,String action){
        var safe=CollectionAdmin.safeReason(reason);
        if(restore!=(row.getDeletedAt()!=null))return;
        Instant now=Instant.ofEpochMilli(Math.max(System.currentTimeMillis(),row.getUpdatedAt().toEpochMilli()+1));
        row.setUpdatedAt(now);
        row.setDeletedAt(restore?null:now);
        row.setVoidReason(restore?null:safe);
        audit.record(user.getId(),action,row.getId(),safe,null);
        em.flush();
    }
}
