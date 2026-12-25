package com.expensetracker;

import java.math.*;
import java.time.*;
import java.util.*;
import jakarta.validation.constraints.*;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import static org.springframework.http.HttpStatus.*;

@Service
@Transactional(readOnly=true)
public class PersonalLedger {
    public enum Kind { MONEY_GIVEN, MONEY_RECEIVED }
    public enum Method { CASH, UPI, BANK_TRANSFER, OTHER }
    public record Contact(@NotBlank @Size(max=120) String name,
        @Pattern(regexp="(?:[+]?[0-9][0-9 -]{5,22})?") String phoneNumber,
        @Email @Size(max=254) String email,@Size(max=1000) String notes,boolean reminders) {}
    public record Entry(UUID clientId,@NotNull UUID friendId,@NotNull Kind transactionType,
        @NotNull @Positive @Digits(integer=14,fraction=2) BigDecimal amount,
        @NotNull LocalDate transactionDate,@NotNull Method paymentMethod,LocalDate expectedRepaymentDate,
        @Size(max=1000) String notes,@Size(max=120) String referenceNumber) {}
    public record Summary(BigDecimal totalMoneyGiven,BigDecimal totalMoneyReceived,BigDecimal outstandingBalance,
        long totalFriends,long pendingFriends,long partiallyPaidFriends,long settledFriends,long overdueFriends,
        long totalTransactions,String currency) {}
    public record Page(List<Map<String,Object>> items,boolean hasNext,int page) {}
    private final NamedParameterJdbcTemplate db;
    public PersonalLedger(NamedParameterJdbcTemplate db){this.db=db;}

    private Map<String,Object> params(UUID owner){
        Map<String,Object> args=new HashMap<>();
        args.put("owner",owner);
        args.put("today",LocalDate.now(ZoneId.of("Asia/Kolkata")));
        return args;
    }

    // A loan is covered when cumulative principal through that loan is at most total repayments.
    // Filter dates and paginate only after computing the complete chronological ledger.
    private static String ledger(boolean single){
        return ledgerFor("user_id=:owner"+(single?" and friend_id=:friend":""),true);
    }
    private static String ledgerFor(String scope,boolean details){
        return """
            select %s,
              sum(case when transaction_type='MONEY_GIVEN' then amount else -amount end)
                over(partition by friend_id order by transaction_date,sequence_no rows unbounded preceding) as running,
              sum(case when transaction_type='MONEY_GIVEN' then amount else 0 end)
                over(partition by friend_id order by transaction_date,sequence_no rows unbounded preceding) as principal,
              sum(case when transaction_type='MONEY_RECEIVED' then amount else 0 end)
                over(partition by friend_id) as repaid
            from personal_transactions t where deleted_at is null and %s
            """.formatted(details?"t.*":"user_id,friend_id,transaction_type,transaction_date,expected_repayment_date",scope);
    }
    private static final String DUE="transaction_type='MONEY_GIVEN' and principal>repaid";
    private static String friendsSql(boolean single){
        return """
            select f.*,coalesce(x.lent,0) as given_total,coalesce(x.paid,0) as received_total,
             coalesce(x.lent-x.paid,0) as outstanding,coalesce(x.entries,0) as tx_count,
             x.last_day,x.next_due,
             case when x.next_due<:today then true else false end as overdue,
             case when x.lent is null or x.lent=x.paid then 'SETTLED'
                  when x.paid=0 then 'PENDING' else 'PARTIALLY_PAID' end as status
            from personal_friends f left join (
              select friend_id,max(principal) as lent,max(repaid) as paid,count(*) as entries,
                max(transaction_date) as last_day,min(case when %s then expected_repayment_date end) as next_due
              from (%s) l group by friend_id
            ) x on x.friend_id=f.id where f.user_id=:owner
            """.formatted(DUE,ledgerFor("user_id=:owner"+(single?" and friend_id=:friend":""),false))+(single?" and f.id=:friend":"");
    }
    public Summary summary(UUID owner){
        return db.queryForObject("""
            select coalesce(sum(given_total),0),coalesce(sum(received_total),0),coalesce(sum(outstanding),0),count(*),
            count(case when outstanding>0 then 1 end),count(case when status='PARTIALLY_PAID' then 1 end),
            count(case when outstanding=0 then 1 end),count(case when overdue then 1 end),coalesce(sum(tx_count),0)
            from (%s) s
            """.formatted(friendsSql(false)),params(owner),(r,i)->new Summary(r.getBigDecimal(1),r.getBigDecimal(2),
            r.getBigDecimal(3),r.getLong(4),r.getLong(5),r.getLong(6),r.getLong(7),r.getLong(8),r.getLong(9),"INR"));
    }
    public BigDecimal outstanding(UUID owner){
        return db.queryForObject("""
            select coalesce(sum(case when transaction_type='MONEY_GIVEN' then amount else -amount end),0)
            from personal_transactions where user_id=:owner and deleted_at is null
            """,params(owner),BigDecimal.class);
    }
    private void lock(UUID owner,UUID friend,boolean active){
        var rows=db.queryForList("select is_active from personal_friends where user_id=:owner and id=:friend for update",
            Map.of("owner",owner,"friend",friend),Boolean.class);
        if(rows.isEmpty())throw new ResponseStatusException(NOT_FOUND);
        if(active&&!rows.get(0))throw new ResponseStatusException(CONFLICT,"Friend is archived");
    }
    @Transactional
    public UUID saveFriend(UUID owner,UUID id,Contact c){
        boolean add=id==null;
        if(add)id=UUID.randomUUID();else lock(owner,id,false);
        var args=params(owner);
        args.put("id",id);args.put("name",c.name().strip());args.put("phone",c.phoneNumber());
        args.put("email",c.email());args.put("notes",c.notes());args.put("reminders",c.reminders());
        db.update(add?"""
            insert into personal_friends(id,user_id,name,phone_number,email,notes,reminders)
            values(:id,:owner,:name,:phone,:email,:notes,:reminders)
            """:"""
            update personal_friends set name=:name,phone_number=:phone,email=:email,notes=:notes,
              reminders=:reminders,updated_at=current_timestamp where id=:id and user_id=:owner
            """,args);
        return id;
    }
    @Transactional
    public void archive(UUID owner,UUID id,boolean archive){
        lock(owner,id,false);
        db.update("update personal_friends set is_active=:active,updated_at=current_timestamp where user_id=:owner and id=:id",
            Map.of("owner",owner,"id",id,"active",!archive));
    }
    /** Permanently deletes a friend and, through the foreign key, all of their transactions. */
    @Transactional
    public void erase(UUID owner,UUID id){
        lock(owner,id,false);
        db.update("delete from personal_friends where user_id=:owner and id=:id",Map.of("owner",owner,"id",id));
    }
    private void validateHistory(Map<String,Object> args){
        var min=db.queryForObject("""
            select min(running) from (
              select sum(case when transaction_type='MONEY_GIVEN' then amount else -amount end)
                over(order by transaction_date,sequence_no rows unbounded preceding) as running
              from personal_transactions where user_id=:owner and friend_id=:friend and deleted_at is null
            ) h
            """,args,BigDecimal.class);
        if(min!=null&&min.signum()<0)throw new ResponseStatusException(CONFLICT,"Repayments exceed the balance on this or a later date");
    }
    @Transactional
    public UUID save(UUID owner,UUID id,Entry e){
        boolean add=id==null;
        if(e.expectedRepaymentDate()!=null&&(e.transactionType()!=Kind.MONEY_GIVEN||
            e.expectedRepaymentDate().isBefore(e.transactionDate())))throw new ResponseStatusException(BAD_REQUEST,"Invalid repayment date");
        if(add&&e.clientId()==null)throw new ResponseStatusException(BAD_REQUEST,"A submission ID is required");
        lock(owner,e.friendId(),true);
        var a=params(owner);
        a.put("friend",e.friendId());a.put("client",e.clientId());a.put("kind",e.transactionType().name());
        a.put("amount",e.amount());a.put("day",e.transactionDate());a.put("method",e.paymentMethod().name());
        a.put("due",e.expectedRepaymentDate());a.put("notes",e.notes());a.put("ref",e.referenceNumber());
        if(add){
            var old=db.queryForList("select * from personal_transactions where user_id=:owner and client_id=:client",a);
            if(!old.isEmpty()){
                var row=old.get(0);
                if(row.get("deleted_at")!=null||!e.friendId().equals(row.get("friend_id"))||
                    !e.transactionType().name().equals(row.get("transaction_type"))||
                    e.amount().compareTo((BigDecimal)row.get("amount"))!=0||
                    !e.transactionDate().toString().equals(row.get("transaction_date").toString())||
                    !e.paymentMethod().name().equals(row.get("payment_method"))||
                    !Objects.equals(e.notes(),row.get("notes"))||!Objects.equals(e.referenceNumber(),row.get("reference_number"))||
                    !Objects.equals(Objects.toString(e.expectedRepaymentDate(),""),Objects.toString(row.get("expected_repayment_date"),"")))
                    throw new ResponseStatusException(CONFLICT,"Submission ID already used");
                return (UUID)row.get("id");
            }
            id=UUID.randomUUID();
        }
        a.put("id",id);
        int changed=db.update(add?"""
            insert into personal_transactions(id,user_id,friend_id,client_id,transaction_type,amount,transaction_date,
              payment_method,expected_repayment_date,notes,reference_number)
            values(:id,:owner,:friend,:client,:kind,:amount,:day,:method,:due,:notes,:ref)
            """:"""
            update personal_transactions set transaction_type=:kind,amount=:amount,transaction_date=:day,
              payment_method=:method,expected_repayment_date=:due,notes=:notes,reference_number=:ref,updated_at=current_timestamp
            where id=:id and friend_id=:friend and user_id=:owner and deleted_at is null
            """,a);
        if(changed!=1)throw new ResponseStatusException(NOT_FOUND);
        validateHistory(a);
        return id;
    }
    @Transactional
    public void remove(UUID owner,UUID id){
        var a=params(owner);a.put("id",id);
        var rows=db.queryForList("select friend_id from personal_transactions where id=:id and user_id=:owner and deleted_at is null",a,UUID.class);
        if(rows.isEmpty())throw new ResponseStatusException(NOT_FOUND);
        lock(owner,rows.get(0),true);a.put("friend",rows.get(0));
        if(db.update("update personal_transactions set deleted_at=current_timestamp,updated_at=current_timestamp where user_id=:owner and id=:id and deleted_at is null",a)!=1)
            throw new ResponseStatusException(NOT_FOUND);
        validateHistory(a);
    }
    private static final String FRIEND_FIELDS="""
        f.id as "id",f.name as "name",f.phone_number as "phoneNumber",f.email as "email",f.notes as "notes",f.is_active as "active",f.reminders as "reminders",
        f.created_at as "createdAt",f.given_total as "totalMoneyGiven",f.received_total as "totalMoneyReceived",
        f.outstanding as "outstandingBalance",f.status as "repaymentStatus",f.overdue as "isOverdue",
        f.last_day as "lastTransactionDate",f.next_due as "nextDueDate",
        case when f.given_total=0 then 0 else round(f.received_total*100.00/f.given_total,2) end as "repaymentPercentage"
        """;
    private static final String TX_FIELDS="""
        t.id as "id",f.name as "name",t.friend_id as "friendId",t.transaction_type as "transactionType",t.amount as "amount",
        t.transaction_date as "transactionDate",t.payment_method as "paymentMethod",t.notes as "notes",
        t.reference_number as "referenceNumber",t.expected_repayment_date as "expectedRepaymentDate",
        t.running as "runningBalance",f.status as "repaymentStatus",f.is_active as "active",
        case when t.transaction_type='MONEY_GIVEN' and t.principal>t.repaid
          then least(t.amount,t.principal-t.repaid) else 0 end as "unpaid",
        case when t.transaction_type='MONEY_GIVEN' and t.principal>t.repaid
          and t.expected_repayment_date<:today then true else false end as "isOverdue"
        """;
    private record Query(String from,Map<String,Object> args,String order) {}
    private Query query(UUID owner,UUID friend,Map<String,String> p,boolean tx){
        var a=params(owner);
        boolean single=friend!=null;
        if(single)a.put("friend",friend);
        String from=" from ("+friendsSql(single)+") f "+
            (tx?"join ("+ledger(single)+") t on t.friend_id=f.id ":"")+"where 1=1 ";
        if(!p.getOrDefault("q","").isBlank()){
            from+="and (lower(f.name) like lower(:q) escape '!' or f.phone_number like :q escape '!') ";
            a.put("q","%"+p.get("q").strip().replace("!","!!").replace("%","!%").replace("_","!_")+"%");
        }
        if(p.containsKey("status")){
            if("PENDING".equals(p.get("status")))from+="and f.outstanding>0 ";
            else {from+="and f.status=:status ";a.put("status",p.get("status"));}
        }
        if("true".equals(p.get("overdue")))from+=tx?
            "and t.transaction_type='MONEY_GIVEN' and t.expected_repayment_date<:today and t.principal>t.repaid ":"and f.overdue ";
        if(p.containsKey("active")){from+="and f.is_active=:active ";a.put("active",Boolean.parseBoolean(p.get("active")));}
        if(tx){
            if("true".equals(p.get("settled")))from+="and t.transaction_type='MONEY_GIVEN' and t.principal<=t.repaid ";
            if(p.containsKey("type")){from+="and t.transaction_type=:kind ";a.put("kind",p.get("type"));}
            if(p.containsKey("method")){from+="and t.payment_method=:method ";a.put("method",p.get("method"));}
            if(p.containsKey("start")){from+="and t.transaction_date>=:start ";a.put("start",LocalDate.parse(p.get("start")));}
            if(p.containsKey("end")){from+="and t.transaction_date<=:end ";a.put("end",LocalDate.parse(p.get("end")));}
            if(a.containsKey("start")&&a.containsKey("end")&&((LocalDate)a.get("start")).isAfter((LocalDate)a.get("end")))
                throw new ResponseStatusException(BAD_REQUEST,"Invalid date range");
        }
        String sort=switch(p.getOrDefault("sort","latest")){
            case "balance" -> "f.outstanding desc,";
            case "name" -> "lower(f.name),";
            default -> tx?"":"f.last_day desc nulls last,";
        };
        return new Query(from,a," order by "+sort+(tx?"t.transaction_date desc,t.sequence_no desc":"f.id"));
    }
    private String select(boolean tx){
        return "select "+(tx?TX_FIELDS:FRIEND_FIELDS);
    }
    public Page list(UUID owner,UUID friend,Map<String,String> p,boolean tx){
        if(friend!=null&&db.queryForList("select id from personal_friends where id=:id and user_id=:owner",
            Map.of("id",friend,"owner",owner)).isEmpty())throw new ResponseStatusException(NOT_FOUND);
        var q=query(owner,friend,p,tx);
        int size=Math.min(100,Math.max(1,Integer.parseInt(p.getOrDefault("size","25"))));
        int page=Math.max(0,Integer.parseInt(p.getOrDefault("page","0")));
        q.args.put("size",size+1);q.args.put("offset",(long)size*page);
        var rows=db.queryForList(select(tx)+q.from+q.order+" limit :size offset :offset",q.args);
        return new Page(rows.subList(0,Math.min(rows.size(),size)),rows.size()>size,page);
    }
    public Map<String,Object> detail(UUID owner,UUID id,boolean tx){
        UUID friend=id;
        if(tx){
            var ids=db.queryForList("select friend_id from personal_transactions where user_id=:owner and id=:id and deleted_at is null",
                Map.of("owner",owner,"id",id),UUID.class);
            if(ids.isEmpty())throw new ResponseStatusException(NOT_FOUND);
            friend=ids.get(0);
        }
        var q=query(owner,friend,Map.of(),tx);
        q.args.put("id",id);
        var rows=db.queryForList(select(tx)+q.from+(tx?"and t.id=:id":""),q.args);
        if(rows.isEmpty())throw new ResponseStatusException(NOT_FOUND);
        return rows.get(0);
    }
    public List<Map<String,Object>> months(UUID owner,UUID friend,Map<String,String> p){
        var q=query(owner,friend,p,true);
        return db.queryForList("""
            select substring(cast(t.transaction_date as varchar),1,7) as "month",
              sum(case when t.transaction_type='MONEY_GIVEN' then t.amount else 0 end) as "given",
              sum(case when t.transaction_type='MONEY_RECEIVED' then t.amount else 0 end) as "received"
            """+q.from+" group by substring(cast(t.transaction_date as varchar),1,7) order by 1 desc",q.args);
    }
    public void export(UUID owner,UUID friend,Map<String,String> p,java.io.PrintWriter out){
        var q=query(owner,friend,p,true);
        out.print("\ufeffID,Friend,Date,Type,Amount,Method,Due,Unpaid,Overdue,Notes,Reference,Running balance\r\n");
        db.query(select(true)+q.from+q.order,q.args,(org.springframework.jdbc.core.RowCallbackHandler)r->{
            var line=new StringJoiner(",");
            for(String key:List.of("id","name","transactionDate","transactionType","amount","paymentMethod",
                "expectedRepaymentDate","unpaid","isOverdue","notes","referenceNumber","runningBalance")){
                String value=Objects.toString(r.getString(key),"");
                if(value.stripLeading().matches("(?s)^[=+@-].*"))value="'"+value;
                line.add("\""+value.replace("\"","\"\"")+"\"");
            }
            out.print(line+"\r\n");
        });
    }
    public Map<String,BigDecimal> preview(UUID owner,UUID friend,UUID edit,Kind kind,BigDecimal amount){
        if(amount.signum()<=0||amount.scale()>2||amount.precision()-amount.scale()>14)
            throw new ResponseStatusException(BAD_REQUEST,"Invalid amount");
        var args=params(owner);args.put("friend",friend);
        String skip="";
        if(edit!=null){
            args.put("edit",edit);
            if(db.queryForList("select id from personal_transactions where user_id=:owner and friend_id=:friend and id=:edit and deleted_at is null",args).isEmpty())
                throw new ResponseStatusException(NOT_FOUND);
            skip=" and t.id<>:edit";
        }
        var rows=db.queryForList("""
            select coalesce(sum(case when t.transaction_type='MONEY_GIVEN' then t.amount else -t.amount end),0)
            from personal_friends f left join personal_transactions t on t.user_id=f.user_id and t.friend_id=f.id
            and t.deleted_at is null
            """+skip+" where f.user_id=:owner and f.id=:friend group by f.id",args,BigDecimal.class);
        if(rows.isEmpty())throw new ResponseStatusException(NOT_FOUND);
        var base=rows.get(0);
        return Map.of("balance",kind==Kind.MONEY_GIVEN?base.add(amount):base.subtract(amount),"maximum",base);
    }

    public List<Map<String,Object>> reminders(){
        var args=new HashMap<String,Object>();
        args.put("today",LocalDate.now(ZoneId.of("Asia/Kolkata")));
        return db.queryForList("""
            select distinct f.user_id,f.id,l.expected_repayment_date from personal_friends f
            join (%s) l on l.friend_id=f.id and l.user_id=f.user_id
            where f.is_active and f.reminders and l.expected_repayment_date<=:today
              and l.transaction_type='MONEY_GIVEN' and l.principal>l.repaid
            """.formatted(ledgerFor("friend_id in (select id from personal_friends where is_active and reminders)",false)),args);
    }
}
