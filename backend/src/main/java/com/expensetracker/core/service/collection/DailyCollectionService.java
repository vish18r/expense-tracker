package com.expensetracker.core.service.collection;

import com.expensetracker.api.rest.collection.dto.CollectionItem;
import com.expensetracker.api.rest.collection.dto.PullCollectionResponse;
import com.expensetracker.api.rest.collection.dto.PushCollectionResponse;
import com.expensetracker.domain.entity.collection.DailyCollectionEntity;
import com.expensetracker.domain.repository.collection.DailyCollectionRepository;
import java.util.List;
import com.expensetracker.api.rest.ledger.dto.LedgerEntryRequest;
import com.expensetracker.domain.entity.ledger.*;
import com.expensetracker.domain.repository.ledger.LedgerEntryRepository;
import com.expensetracker.core.service.ledger.LedgerWriter;
import java.math.BigDecimal;
import java.util.UUID;
import com.expensetracker.core.service.audit.AuditService;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.entity.user.UserRole;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.jdbc.core.JdbcTemplate;
import java.time.*;
import java.util.ArrayList;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Server copy of the Daily collection. Manual payments use client IDs. Paytm also matches notification fingerprints. For an existing row, the version with the newer updatedAt wins.
 */
@Service
public class DailyCollectionService {

    private static final int PAGE_SIZE = 500;
    private static final UUID ZERO_ID = new UUID(0L, 0L);

    private final DailyCollectionRepository repository;

    private final JdbcTemplate db;
    private final AuditService audit;
    private final LedgerWriter ledger;
    private final LedgerEntryRepository entries;

    public DailyCollectionService(DailyCollectionRepository repository, JdbcTemplate db, AuditService audit,
                                  LedgerWriter ledger, LedgerEntryRepository entries) {
        this.entries = entries;
        this.ledger = ledger;
        this.repository = repository;
        this.db = db;
        this.audit = audit;
    }

    // Staff creation is recorded transactionally by AdminUserService.
    public List<UUID> scope(UserEntity user) {
        var ids = new ArrayList<UUID>();
        ids.add(user.getId());
        if (user.getRole() == UserRole.SUPER_ADMIN) {
            ids.addAll(db.queryForList("select target_id from audit_log where action='USER_CREATED' "
                    + "and detail='role STAFF' and actor_id=? and target_id is not null", UUID.class, user.getId()));
        }
        return ids;
    }

    @Transactional
    public PushCollectionResponse push(UserEntity user, List<CollectionItem> items) {
        var users = scope(user);
        int applied = 0;
        for (var item : items) {
            if (upsert(user, users, item)) applied++;
        }
        return new PushCollectionResponse(applied, items.size() - applied);
    }

    private boolean upsert(UserEntity user, List<UUID> users, CollectionItem item) {
        UUID actor = user.getId();
        UUID userId = item.addedBy() == null ? actor : item.addedBy();
        if (!users.contains(userId)) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        boolean auto = "PAYTM".equals(item.source());
        // V11 requires a unique, non-null storage key even for manual rows.
        String key = auto ? item.fingerprint() : "manual:" + item.clientId();
        if (auto && (key == null || key.isBlank() || key.startsWith("manual:")))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        var existing = repository.findByUserIdAndClientId(userId, item.clientId());
        if (auto && existing.isEmpty()) existing = repository.findByUserIdAndFingerprint(userId, key);
        if (existing.isEmpty() && !actor.equals(userId)) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        var row = existing.orElseGet(() -> new DailyCollectionEntity(userId, item.clientId(), key,
                item.source(), item.amountPaise(), "", item.eventType(), item.occurredAt(), item.updatedAt()));
        if (existing.isPresent()) {
            if (!item.updatedAt().isAfter(row.getUpdatedAt()) || row.getDeletedAt() != null) return false;
            if (auto != "PAYTM".equals(row.getSource()) || (auto && !row.getFingerprint().equals(key)))
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
            if (auto && !item.deleted()) return false;
        }
        if (existing.isPresent() && item.deleted()) {
            row.reverse(item.updatedAt());
        } else {
            if (existing.isPresent()) row.edited(item.updatedAt());
            row.annotate(userId, item.note());
            row.apply(item.clientId(), item.source(), item.amountPaise(),
                    item.payerName() == null ? "" : item.payerName(), item.eventType(), item.occurredAt(),
                    item.updatedAt(), item.deleted() ? item.updatedAt() : null);
        }
        if (user.getRole() == UserRole.STAFF || user.getRole() == UserRole.SUPER_ADMIN) {
            reconcileLedger(actor, row);
        }
        repository.saveAndFlush(row);
        audit.record(actor, item.deleted() ? "COLLECTION_DELETE" : existing.isPresent() ? "COLLECTION_EDIT" :
                "COLLECTION_ADD", row.getId(), existing.isPresent() ? "Daily collection change" : null, null);
        return true;
    }

    // A phone may have sent the append-only ledger copy before the Daily outbox.
    // Never use a ledger id supplied by the client or reverse another account's payment.
    void reconcileLedger(UUID actor, DailyCollectionEntity row) {
        var found = row.getLedgerId() == null ? entries.findByIdempotencyKey(row.getFingerprint())
                : entries.findById(row.getLedgerId());
        if (found.isEmpty()) return;
        var previous = found.get();
        if (!row.getUserId().equals(previous.getEnteredBy()) || !previous.getEventType().isSale()
                || entries.existsByReversesEntryId(previous.getId())) return;
        row.linkLedger(previous.getId());
        if (row.getDeletedAt() != null) {
            ledger.reverse(actor, previous.getId(), "Daily collection deletion", null, null);
            return;
        }
        if ("PAYTM".equals(row.getSource())) return;
        var amount = BigDecimal.valueOf(row.getAmountPaise(), 2);
        var type = "CASH".equals(row.getSource()) || "MANUAL".equals(row.getSource())
                ? LedgerEventType.CASH_SALE : LedgerEventType.UPI_SALE;
        String payer = row.getPayerName().isBlank() ? "Shop sale" : row.getPayerName();
        if (previous.getAmount().compareTo(amount) == 0 && type == previous.getEventType()
                && payer.equals(previous.getPayerName())
                && previous.getOccurredAt().getEpochSecond() == row.getOccurredAt().getEpochSecond()) return;
        var correction = new LedgerEntryRequest(type, amount, payer, row.getNote(), row.getOccurredAt(),
                LedgerDirection.CREDIT, LedgerSource.MANUAL, "daily:" + UUID.randomUUID());
        var result = ledger.reverse(actor, previous.getId(), "Daily collection edit", correction, null);
        row.linkLedger(result.corrected().getId());
    }

    /** One page of rows changed after the cursor, oldest first. Deleted rows are included so deletes sync. */
    public PullCollectionResponse pull(UserEntity user, String cursor) {
        Instant after = Instant.EPOCH;
        UUID afterId = ZERO_ID;
        if (cursor != null && !cursor.isBlank()) {
            String[] parts = cursor.split("\\|", 2);
            try {
                after = Instant.parse(parts[0]);
                afterId = UUID.fromString(parts[1]);
            } catch (RuntimeException badCursor) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "cursor is not valid");
            }
        }
        List<DailyCollectionEntity> rows = repository.findAfter(scope(user), after, afterId, PageRequest.of(0, PAGE_SIZE));
        List<CollectionItem> items = rows.stream().map(DailyCollectionService::toItem).toList();
        String next = null;
        if (rows.size() == PAGE_SIZE) {
            DailyCollectionEntity last = rows.get(rows.size() - 1);
            next = last.getUpdatedAt() + "|" + last.getId();
        }
        var authors = new java.util.HashMap<UUID,String>();
        var ids = items.stream().map(CollectionItem::addedBy).distinct().toList();
        if (!ids.isEmpty()) {
            db.query("select id,first_name,last_name from users where id in ("
                    + String.join(",", java.util.Collections.nCopies(ids.size(),"?")) + ")", r -> {
                authors.put(r.getObject(1, UUID.class), (java.util.Objects.toString(r.getString(2),"")
                        + " " + java.util.Objects.toString(r.getString(3),"")).trim());
            },ids.toArray());
        }
        return new PullCollectionResponse(items, next, Instant.now(),authors);
    }

    /** Live rows only: count, sum of amounts in paise, newest change. */
    public Object[] summarize(UUID userId) {
        return repository.summarize(userId).get(0);
    }

    private static CollectionItem toItem(DailyCollectionEntity e) {
        return new CollectionItem(e.getClientId(), "PAYTM".equals(e.getSource()) ? e.getFingerprint() : null, e.getSource(), e.getAmountPaise(),
                e.getPayerName(), e.getEventType(), e.getOccurredAt(), e.getUpdatedAt(), e.getDeletedAt() != null, e.getNote(), e.getAddedBy());
    }

    public record Source(@NotNull UUID clientId, @NotBlank @Size(max=60) String name,
                         @NotBlank @Size(max=40) String icon, @NotNull @Pattern(regexp="#[a-fA-F0-9]{6}") String color,
                         @NotNull Instant updatedAt, boolean deleted) {}
    public record SourceBatch(@NotNull @Size(max=500) List<@Valid @NotNull Source> items) {}
    public record SourcePage(List<Source> items, String nextCursor) {}

    @Transactional
    public PushCollectionResponse saveSources(UserEntity user, List<Source> items) {
        if (user.getRole() == UserRole.STAFF) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        int applied = 0;
        for (var s : items) {
            var id = user.getId();
            var times = db.queryForList("select updated_at from collection_sources where user_id=? and client_id=? for update",
                    OffsetDateTime.class, id, s.clientId());
            if (!times.isEmpty() && !s.updatedAt().isAfter(times.get(0).toInstant())) continue;
            db.update(times.isEmpty() ?
                    "insert into collection_sources(name,icon,color,updated_at,deleted_at,user_id,client_id) values(?,?,?,?,?,?,?)" :
                    "update collection_sources set name=?,icon=?,color=?,updated_at=?,deleted_at=? where user_id=? and client_id=?",
                    s.name(), s.icon(), s.color(), s.updatedAt().atOffset(ZoneOffset.UTC),
                    s.deleted() ? s.updatedAt().atOffset(ZoneOffset.UTC) : null, id, s.clientId());
            audit.record(id, s.deleted() ? "SOURCE_DELETE" : "SOURCE_SAVE", s.clientId(), null, null);
            applied++;
        }
        return new PushCollectionResponse(applied, items.size()-applied);
    }

    public SourcePage sources(UserEntity user, String cursor) {
        UUID owner = user.getId();
        if (user.getRole() == UserRole.STAFF) {
            var owners = db.queryForList("select actor_id from audit_log where action='USER_CREATED' "
                    + "and detail='role STAFF' and target_id=?", UUID.class, owner);
            if (owners.size() == 1) owner = owners.get(0);
        }
        UUID after;
        try { after = cursor == null ? null : UUID.fromString(cursor); }
        catch (IllegalArgumentException ex) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST); }
        var rows = db.query("select * from collection_sources where user_id=? "
                + (after == null ? "" : "and client_id>? ") + "order by client_id limit 500",
                (rs,n) -> new Source(rs.getObject("client_id", UUID.class), rs.getString("name"),
                        rs.getString("icon"), rs.getString("color"), rs.getTimestamp("updated_at").toInstant(),
                        rs.getTimestamp("deleted_at") != null),
                after == null ? new Object[]{owner} : new Object[]{owner,after});
        return new SourcePage(rows, rows.size() == PAGE_SIZE ? rows.get(PAGE_SIZE-1).clientId().toString() : null);
    }

    public Object range(UserEntity user, LocalDate from, LocalDate to) {
        if (to.isBefore(from)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        var zone = ZoneId.of("Asia/Kolkata");
        var days = new TreeMap<String,Long>();
        var sources = new TreeMap<String,Long>();
        var ids = scope(user);
        var args = new ArrayList<Object>(ids);
        args.add(from.atStartOfDay(zone).toOffsetDateTime());
        args.add(to.plusDays(1).atStartOfDay(zone).toOffsetDateTime());
        db.query("select cast(occurred_at at time zone 'Asia/Kolkata' as date) as sale_day, "
                + "case when source='MANUAL' then 'CASH' else source end as channel, sum(amount_paise) "
                + "from daily_collection where user_id in (" + String.join(",",java.util.Collections.nCopies(ids.size(),"?"))
                + ") and occurred_at>=? and occurred_at<? and deleted_at is null and event_type in ('UPI_SALE','CASH_SALE') "
                + "group by sale_day, channel", rs -> {
                    days.merge(rs.getString(1), rs.getLong(3), Long::sum);
                    sources.merge(rs.getString(2), rs.getLong(3), Long::sum);
                }, args.toArray());
        long cash = sources.getOrDefault("CASH",0L);
        long total = days.values().stream().mapToLong(Long::longValue).sum();
        return Map.of("byDay", days, "bySource", sources, "cashPaise", cash, "onlinePaise", total-cash);
    }
}
