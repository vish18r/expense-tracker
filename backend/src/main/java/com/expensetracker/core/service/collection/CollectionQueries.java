package com.expensetracker.core.service.collection;

import com.expensetracker.domain.entity.user.*;
import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.*;
import java.time.format.TextStyle;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class CollectionQueries {
    static final ZoneId IST = ZoneId.of("Asia/Kolkata");
    private final NamedParameterJdbcTemplate sql;
    private final DailyCollectionService daily;
    public CollectionQueries(NamedParameterJdbcTemplate sql, DailyCollectionService daily) {
        this.sql=sql;
        this.daily=daily;
    }
    public record Hit(String scope,String id,String title,String detail,LocalDate date,BigDecimal amount) {}
    public record Entry(UUID id, UUID staff, String name, String source, String channel, String color,
                        String payer, String note, Instant time, long paise, boolean edited, boolean voided) {
        public LocalDate day(){return time.atZone(IST).toLocalDate();}
    }
    static ResponseStatusException invalid(){return new ResponseStatusException(HttpStatus.BAD_REQUEST);}
    static void admin(UserEntity u){
        if(u.getRole()!=UserRole.SUPER_ADMIN)throw new ResponseStatusException(HttpStatus.FORBIDDEN);
    }

    private static final String SHOP = """
          from daily_collection d left join users u on u.id=d.user_id
          left join collection_sources s on cast(s.client_id as varchar)=d.source and s.user_id=:owner
          where d.user_id in (:users) and d.event_type in ('UPI_SALE','CASH_SALE')
          """;
    private static final String CHANNEL="case when d.source='MANUAL' then 'CASH' else d.source end";
    static final String NAME="trim(coalesce(u.first_name,'')||' '||coalesce(u.last_name,''))";
    static final String DAY="cast(d.occurred_at at time zone 'Asia/Kolkata' as date)";
    private static final String CHANNEL_NAME="coalesce(s.name,replace("+CHANNEL+",'_',' '))";
    private static final String[] FIELDS={"d.payer_name","d.note","d.source","s.name","u.first_name","u.last_name",
            "cast(d.user_id as varchar)",CHANNEL_NAME,"'income'"};

    static class Filter {
        final Map<String,Object> args=new HashMap<>();
        final StringBuilder where=new StringBuilder();
        String order="";
        void add(String condition,String key,Object value){
            where.append(" and ").append(condition);
            args.put(key,value);
        }
        void page(Map<String,String> p){
            int page=Integer.parseInt(p.getOrDefault("page","0"));
            if(page<0)throw invalid();
            args.put("skip",50L*page);
            order+=" limit 50 offset :skip";
        }
        void search(Map<String,String> p,String day,String amount,String... fields){
            if(day!=null){
                for(String k:List.of("from","to")) if(!p.getOrDefault(k,"").isBlank()){
                    LocalDate date=LocalDate.parse(p.get(k));
                    if(day.equals(DAY)){
                        boolean from=k.equals("from");
                        add("d.occurred_at "+(from?">=":"<")+":"+k,k,
                                (from?date:date.plusDays(1)).atStartOfDay(IST).toOffsetDateTime());
                    } else add(day+(k.equals("from")?">=":"<=")+":"+k,k,date);
                }
            }
            String query=Normalizer.normalize(p.getOrDefault("q","").strip().toLowerCase(Locale.ROOT),Normalizer.Form.NFD)
                    .replaceAll("\\p{M}","").replaceAll("this\\s+week","thisweek");
            if(query.length()>120)throw invalid();
            var tokens=query.split("\\s+");
            LocalDate today=LocalDate.now(IST);
            for(int i=0;i<tokens.length;i++){
                String w=tokens[i],key="w"+i;
                if(w.isEmpty())continue;
                if(day!=null){
                    if(w.equals("today")||w.equals("yesterday")){
                        add(day+"=:"+key,key,today.minusDays(w.equals("today")?0:1));continue;
                    }
                    if(w.equals("thisweek")){
                        add(day+" between :"+key+" and :today",key,today.with(DayOfWeek.MONDAY));
                        args.put("today",today);continue;
                    }
                    if(month(w)>0){add("extract(month from "+day+")=:"+key,key,month(w));continue;}
                    if(w.matches("\\d{1,4}")&&((i>0&&month(tokens[i-1])>0)||(i+1<tokens.length&&month(tokens[i+1])>0))){
                        add("extract("+(w.length()==4?"year":"day")+" from "+day+")=:"+key,key,Integer.parseInt(w));continue;
                    }
                    if(w.matches("\\d{4}-\\d{2}-\\d{2}")){add(day+"=:"+key,key,LocalDate.parse(w));continue;}
                }
                if(amount!=null&&w.matches("[<>]?\\d+(\\.\\d+)?")){
                    String op=w.startsWith(">")?">":w.startsWith("<")?"<":"=";
                    add(amount+op+":"+key,key,new BigDecimal(w.replaceAll("[<>]","")));continue;
                }
                if(amount!=null&&w.matches("\\d+(\\.\\d+)?-\\d+(\\.\\d+)?")){
                    String[] range=w.split("-");
                    add(amount+" between :"+key+" and :"+key+"end",key,new BigDecimal(range[0]));
                    args.put(key+"end",new BigDecimal(range[1]));continue;
                }
                var or=new StringJoiner(" or ","(",")");
                for(String field:fields)or.add("translate(lower("+field+"), 'áàâäãåéèêëíìîïóòôöõúùûüñçýÿ', "+
                        "'aaaaaaeeeeiiiiooooouuuuncyy') like :"+key+" escape '!'");
                add(or.toString(),key,"%"+w.replace("!","!!").replace("%","!%").replace("_","!_")+"%");
            }
        }
        static int month(String token){
            for(var m:Month.values()) if(m.name().equalsIgnoreCase(token)||
                    m.getDisplayName(TextStyle.SHORT,Locale.ENGLISH).equalsIgnoreCase(token))return m.getValue();
            return 0;
        }
    }

    UUID shopId(UserEntity user){
        UUID owner=user.getId();
        if(user.getRole()==UserRole.STAFF){
            var ids=sql.queryForList("select actor_id from audit_log where action='USER_CREATED' and detail='role STAFF' and target_id=:id",
                    Map.of("id",owner),UUID.class);
            if(ids.size()==1&&ids.get(0)!=null)owner=ids.get(0);
        }
        return owner;
    }

    static void reportFilters(Filter f,Map<String,String> p,String channel){
        if(!p.getOrDefault("staff","").isBlank())f.add("d.user_id=:staff","staff",UUID.fromString(p.get("staff")));
        if(!p.getOrDefault("source","").isBlank())f.add(channel+"=:source","source",p.get("source"));
        if(!p.getOrDefault("min","").isBlank())f.add("d.amount_paise>=:min","min",new BigDecimal(p.get("min")).movePointRight(2));
        if(!p.getOrDefault("max","").isBlank())f.add("d.amount_paise<=:max","max",new BigDecimal(p.get("max")).movePointRight(2));
    }

    private Filter shop(UserEntity user,Map<String,String> p){
        Filter f=new Filter();
        f.args.put("users",daily.scope(user));
        UUID owner=shopId(user);
        f.args.put("owner",owner);
        reportFilters(f,p,CHANNEL);
        switch(p.getOrDefault("type","").toLowerCase(Locale.ROOT)){
            case "auto" -> f.where.append(" and d.source='PAYTM'");
            case "manual" -> f.where.append(" and d.source<>'PAYTM'");
        }
        f.search(p,DAY,"(d.amount_paise/100.0)",FIELDS);
        f.order=" order by d.occurred_at desc,d.id";
        return f;
    }

    public List<Entry> entries(UserEntity user,Map<String,String> p,boolean paged){
        admin(user);
        var f=shop(user,p);
        if(paged)f.page(p);
        return sql.query("select d.id,d.user_id,"+NAME+","+CHANNEL+","+CHANNEL_NAME+
                ",s.color,d.payer_name,d.note,d.occurred_at,d.amount_paise,d.edited_at,d.deleted_at "+SHOP+f.where+f.order,
                f.args,(r,n)->new Entry(r.getObject(1,UUID.class),r.getObject(2,UUID.class),r.getString(3),
                        r.getString(4),r.getString(5),r.getString(6),r.getString(7),r.getString(8),
                        r.getTimestamp(9).toInstant(),r.getLong(10),r.getTimestamp(11)!=null,r.getTimestamp(12)!=null));
    }

    public List<Hit> search(UserEntity user,Map<String,String> p){
        String scope=p.getOrDefault("scope","Transactions");
        Filter f=new Filter();
        f.args.put("id",user.getId());
        String select;
        switch(scope.toLowerCase(Locale.ROOT)){
            case "shop","daily-collection" -> {
                f=shop(user,p);
                select="select d.client_id,"+CHANNEL_NAME+",trim(coalesce(d.payer_name,'')||' '||coalesce(d.note,'')||' '||"+
                        NAME+"),"+DAY+",d.amount_paise/100.0 "+SHOP+" and d.deleted_at is null";
            }
            case "transactions" -> {
                select="select t.id,c.name,trim(coalesce(t.note,'')||' '||t.type),t.transaction_date,t.amount "+
                        "from transactions t join categories c on c.id=t.category_id and c.user_id=t.user_id "+
                        "left join payee_names p on p.user_id=t.user_id and p.raw_key=lower(t.note) "+
                        "where t.user_id=:id and not t.deleted";
                f.search(p,"t.transaction_date","t.amount","c.name","t.note","t.type","p.display_name");
                f.order=" order by t.transaction_date desc,t.id";
            }
            case "categories" -> {
                select="select id,name,type,null,null from categories where user_id=:id and not deleted";
                f.search(p,null,null,"name","type");f.order=" order by name,id";
            }
            case "payees" -> {
                select="select raw_key,display_name,raw,null,null from payee_names where user_id=:id";
                f.search(p,null,null,"display_name","raw");f.order=" order by raw_key";
            }
            case "messages" -> {
                select="select client_id,merchant,'',"+DAY+",amount_paise/100.0 from captured_payments d where user_id=:id and deleted_at is null";
                f.search(p,DAY,"(amount_paise/100.0)","merchant");f.order=" order by occurred_at desc,id";
            }
            case "chat" -> {
                select="select id,content,role,cast(created_at as date),null from ai_messages where user_id=:id";
                f.search(p,"cast(created_at as date)",null,"content");f.order=" order by created_at desc,id";
            }
            case "notifications" -> {
                select="select id,title,'',cast(created_at as date),null from notifications where user_id=:id and dismissed_at is null";
                f.search(p,"cast(created_at as date)",null,"title");f.order=" order by created_at desc,id";
            }
            default -> throw invalid();
        }
        f.page(p);
        return sql.query(select+f.where+f.order,f.args,(r,n)->new Hit(scope,r.getString(1),r.getString(2),
                r.getString(3),r.getObject(4,LocalDate.class),r.getBigDecimal(5)));
    }

    public record Rank(String key,String label,long paise,long count,String color) {}
    public record Summary(long total,long count,long cash,long online,List<Rank> days,List<Rank> staff,
                          List<Rank> sources,Map<String,Long> differences,boolean shareTotal) {}
    private static class Totals {
        final Map<String,Rank> rows=new TreeMap<>();
        void add(String key,String label,long paise,long count,String color){
            rows.merge(key,new Rank(key,label,paise,count,color),
                    (a,b)->new Rank(key,label,a.paise+b.paise,a.count+b.count,color));
        }
        List<Rank> ranked(){return rows.values().stream().sorted(Comparator.comparingLong(Rank::paise).reversed()).toList();}
    }

    public Summary summary(UserEntity user,Map<String,String> p){
        admin(user);
        Filter f=shop(user,p);
        return summarize(user,p,f,SHOP,CHANNEL,CHANNEL_NAME,true);
    }

    Summary summarize(UserEntity user,Map<String,String> p,Filter f,String table,String channel,String channelName,boolean closings){
        Totals days=new Totals(),staff=new Totals(),sources=new Totals();
        Map<String,Long> cashDays=new TreeMap<>();
        String group=DAY+",d.user_id,"+NAME+","+channel+","+channelName+",s.color";
        sql.query("select "+group+",sum(d.amount_paise),count(*) "+table+" and d.deleted_at is null "+
                f.where+" group by "+group,f.args,r->{
            String date=r.getString(1),id=r.getString(2),source=r.getString(4);
            long value=r.getLong(7),count=r.getLong(8);
            days.add(date,date,value,count,null);
            staff.add(id,r.getString(3),value,count,null);
            sources.add(source,r.getString(5),value,count,r.getString(6));
            if("CASH".equals(source))cashDays.merge(date,value,Long::sum);
        });
        long total=days.rows.values().stream().mapToLong(Rank::paise).sum();
        long count=days.rows.values().stream().mapToLong(Rank::count).sum();
        long cash=cashDays.values().stream().mapToLong(Long::longValue).sum();
        var differences=new TreeMap<String,Long>();
        if(closings&&List.of("staff","source","min","max","type","q").stream().allMatch(k->p.getOrDefault(k,"").isBlank())){
            var closing=new Filter();
            closing.search(p,"day_key",null);
            closing.args.put("id",user.getId());
            sql.query("select day_key,amount_paise from closing_cash where shop_id=:id"+closing.where,closing.args,r->{
                String date=r.getString(1);
                long delta=r.getLong(2)-cashDays.getOrDefault(date,0L);
                if(delta!=0)differences.put(date,delta);
            });
        }
        return new Summary(total,count,cash,total-cash,List.copyOf(days.rows.values()),staff.ranked(),
                sources.ranked(),differences,user.isShareShopTotal());
    }
}
