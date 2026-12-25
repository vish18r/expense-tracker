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
import java.math.BigDecimal;
import java.math.RoundingMode;
import org.springframework.web.context.request.WebRequest;

@RestController
@RequiredArgsConstructor
public class HomeSummary {
    private final PersonalLedger personal;
    private final UserRepository users;
    private ShopQueries db;
    @org.springframework.beans.factory.annotation.Autowired
    void configureDatabase(javax.sql.DataSource source) { db=new ShopQueries(source); }

    @GetMapping("/api/home/summary")
    @Transactional(readOnly=true)
    public ResponseEntity<?> summary(Principal principal, WebRequest request) {
        UUID id=com.expensetracker.config.JwtAuthenticationFilter.verifiedRead(principal)
                .orElseGet(() -> users.findByEmailIgnoreCase(principal.getName()).orElseThrow()).getId();
        LocalDate today=LocalDate.now(ZoneId.of("Asia/Kolkata"));
        LocalDate first=today.withDayOfMonth(1);
        var loans=personal.summary(id);
        var data=db.queryForObject("""
            select coalesce(sum(case when type='income' then amount when type='expense' then -amount else 0 end),0),
            coalesce(sum(case when type='income' and transaction_date between ? and ? then amount else 0 end),0),
            coalesce(sum(case when type='expense' and transaction_date between ? and ? then amount else 0 end),0),
            coalesce(sum(case when type='expense' and transaction_date=? then amount else 0 end),0)
            from transactions where user_id=? and not deleted
            """,(r,n)->{
                var values=new LinkedHashMap<String,Object>();
                BigDecimal balance=r.getBigDecimal(1).subtract(loans.outstandingBalance());
                values.put("personalTransactions",loans);
                values.put("availableBalance",balance);
                values.put("monthIncome",r.getBigDecimal(2));
                values.put("monthExpense",r.getBigDecimal(3));
                values.put("todaySpend",r.getBigDecimal(4));
                values.put("safeToSpendToday",balance.max(BigDecimal.ZERO).divide(
                    BigDecimal.valueOf(today.lengthOfMonth()-today.getDayOfMonth()+1L),2,RoundingMode.DOWN));
                return values;
            },first,first.plusMonths(1).minusDays(1),first,first.plusMonths(1).minusDays(1),today,id);
        data.put("transactions",db.queryForList("""
            select t.id,t.type,t.amount,t.transaction_date,t.category_id,c.icon,c.color
            from transactions t left join categories c on c.id=t.category_id and c.user_id=t.user_id
            where t.user_id=? and not t.deleted order by t.transaction_date desc,t.created_at desc,t.id limit 5
            """,id));
        data.put("unreadCount",db.queryForObject("select count(*) from notifications where user_id=? and read_at is null and dismissed_at is null",Long.class,id));
        String tag="W/\""+Integer.toHexString(Objects.hash(id,today,data))+"\"";
        if(request.checkNotModified(tag))return ResponseEntity.status(NOT_MODIFIED).eTag(tag).build();
        return ResponseEntity.ok().cacheControl(CacheControl.noCache().cachePrivate()).eTag(tag).body(data);
    }
}