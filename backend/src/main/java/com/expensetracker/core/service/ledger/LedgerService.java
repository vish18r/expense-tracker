package com.expensetracker.core.service.ledger;

import com.expensetracker.api.rest.ledger.dto.LedgerEntryRequest;
import com.expensetracker.api.rest.ledger.dto.LedgerEntryResponse;
import com.expensetracker.api.rest.ledger.dto.LedgerSummaryResponse;
import com.expensetracker.api.rest.ledger.dto.LedgerTodayResponse;
import com.expensetracker.api.rest.ledger.dto.LedgerTotals;
import com.expensetracker.common.util.TimeSupport;
import com.expensetracker.domain.entity.ledger.LedgerDirection;
import com.expensetracker.domain.entity.ledger.LedgerEntryEntity;
import com.expensetracker.domain.entity.ledger.LedgerEventType;
import com.expensetracker.domain.entity.ledger.LedgerSource;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.entity.user.UserRole;
import com.expensetracker.domain.repository.ledger.LedgerEntryRepository;
import com.expensetracker.domain.repository.user.UserRepository;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Reads and writes the collection ledger on behalf of a signed-in user. STAFF only ever see and add their own
 * entries; the super admin sees everything. Day boundaries are Asia/Kolkata midnights.
 */
@Service
public class LedgerService {

    private static final UUID NO_USER = new UUID(0L, 0L);
    private static final int TODAY_LIMIT = 500;

    private final LedgerWriter writer;
    private final LedgerEntryRepository repository;
    private final UserRepository userRepository;

    public LedgerService(LedgerWriter writer, LedgerEntryRepository repository, UserRepository userRepository) {
        this.writer = writer;
        this.repository = repository;
        this.userRepository = userRepository;
    }

    /** An added entry and whether it was newly created (false = the same idempotency key was already saved). */
    public record AddResult(LedgerEntryResponse entry, boolean created) {
    }

    /** Adds an entry under the signed-in user's own id, whatever their role. */
    public AddResult add(UserEntity actor, LedgerEntryRequest request, String ip) {
        if (request.eventType() == LedgerEventType.REVERSAL) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Use the reverse endpoint to correct an entry");
        }
        LedgerWriter.Added added;
        try {
            added = writer.add(actor.getId(), request, ip);
        } catch (DataIntegrityViolationException raced) {
            // Two requests with the same idempotency key arrived together: the other one won, return its entry.
            LedgerEntryEntity existing = repository.findByIdempotencyKey(request.idempotencyKey())
                    .orElseThrow(() -> raced);
            added = new LedgerWriter.Added(existing, false);
        }
        if (!actor.getId().equals(added.entry().getEnteredBy())) {
            // The key belongs to someone else's entry: never reveal it.
            throw new ResponseStatusException(HttpStatus.CONFLICT, "idempotencyKey already used");
        }
        return new AddResult(toResponse(added.entry(), false, null), added.created());
    }

    /** Saves a confirmed Paytm for Business payment as a UPI sale, using the notification fingerprint as the key. */
    public AddResult createFromCapturedPayment(UserEntity actor, String payerName, BigDecimal amount, Instant occurredAt,
                                               String fingerprint, String ip) {
        return add(actor, new LedgerEntryRequest(LedgerEventType.UPI_SALE, amount, payerName, null, occurredAt, null,
                LedgerSource.PAYTM_BUSINESS, fingerprint), ip);
    }

    public record ReverseResult(LedgerEntryResponse reversal, LedgerEntryResponse corrected) {
    }

    public ReverseResult reverse(UserEntity actor, UUID entryId, String reason, LedgerEntryRequest correction, String ip) {
        if (correction != null && correction.eventType() == LedgerEventType.REVERSAL) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The correction cannot be a reversal");
        }
        LedgerWriter.Reversed r = writer.reverse(actor.getId(), entryId, reason.trim(), correction, ip);
        return new ReverseResult(toResponse(r.reversal(), false, null),
                r.corrected() == null ? null : toResponse(r.corrected(), false, null));
    }

    @Transactional(readOnly = true)
    public LedgerTodayResponse today(UserEntity actor) {
        LocalDate date = TimeSupport.today();
        Window w = Window.of(date, date);
        boolean all = actor.getRole() == UserRole.SUPER_ADMIN;
        Page<LedgerEntryEntity> page = repository.search(w.from, w.to, all, scopeUser(actor, all), true,
                LedgerEventType.OTHER, org.springframework.data.domain.PageRequest.of(0, TODAY_LIMIT));
        return new LedgerTodayResponse(date, toResponses(page.getContent(), all), totals(w, actor, all));
    }

    @Transactional(readOnly = true)
    public LedgerSummaryResponse summary(UserEntity actor, LocalDate date) {
        LocalDate day = date == null ? TimeSupport.today() : date;
        boolean all = actor.getRole() == UserRole.SUPER_ADMIN;
        return new LedgerSummaryResponse(day, totals(Window.of(day, day), actor, all));
    }

    /** Super admin only (enforced on the controller): filtered, paged view of the whole ledger. */
    @Transactional(readOnly = true)
    public Page<LedgerEntryResponse> search(LocalDate from, LocalDate to, UUID user, LedgerEventType eventType,
                                            Pageable pageable) {
        LocalDate start = from == null ? LocalDate.of(2000, 1, 1) : from;
        LocalDate end = to == null ? TimeSupport.today() : to;
        if (end.isBefore(start)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "'to' must not be before 'from'");
        }
        Window w = Window.of(start, end);
        Page<LedgerEntryEntity> page = repository.search(w.from, w.to, user == null, user == null ? NO_USER : user,
                eventType == null, eventType == null ? LedgerEventType.OTHER : eventType, pageable);
        List<LedgerEntryResponse> items = toResponses(page.getContent(), true);
        return new org.springframework.data.domain.PageImpl<>(items, pageable, page.getTotalElements());
    }

    // ---- helpers ----

    private UUID scopeUser(UserEntity actor, boolean all) {
        return all ? NO_USER : actor.getId();
    }

    private LedgerTotals totals(Window w, UserEntity actor, boolean all) {
        UUID user = scopeUser(actor, all);
        Aggregate agg = aggregate(repository.totalsByEventType(w.from, w.to, all, user), 0);
        long paymentCount = repository.countLiveSales(w.from, w.to, LedgerEventType.SALE_TYPES, LedgerDirection.CREDIT,
                all, user);
        List<LedgerTotals.UserTotal> byUser = null;
        if (all) {
            Map<UUID, List<Object[]>> grouped = new LinkedHashMap<>();
            for (Object[] row : repository.totalsByUser(w.from, w.to)) {
                grouped.computeIfAbsent((UUID) row[0], k -> new ArrayList<>()).add(row);
            }
            Map<UUID, String> names = names(grouped.keySet());
            byUser = new ArrayList<>();
            for (var e : grouped.entrySet()) {
                Aggregate a = aggregate(e.getValue(), 1);
                byUser.add(new LedgerTotals.UserTotal(e.getKey(), names.get(e.getKey()), a.credits, a.debits,
                        a.credits.subtract(a.debits), a.sales, a.count));
            }
        }
        List<LedgerTotals.EventTotal> byEvent = new ArrayList<>();
        for (var e : agg.byEvent.entrySet()) {
            byEvent.add(new LedgerTotals.EventTotal(e.getKey().name(), e.getValue()[0], e.getValue()[1],
                    e.getValue()[2].longValue()));
        }
        return new LedgerTotals(agg.credits, agg.debits, agg.credits.subtract(agg.debits), agg.sales, paymentCount,
                byEvent, byUser);
    }

    /** Sums rows shaped [..., eventType, reversedEventType, direction, count, sum] starting at {@code offset}. */
    private static Aggregate aggregate(List<Object[]> rows, int offset) {
        Aggregate a = new Aggregate();
        for (Object[] row : rows) {
            LedgerEventType type = (LedgerEventType) row[offset];
            LedgerEventType reversed = (LedgerEventType) row[offset + 1];
            LedgerDirection direction = (LedgerDirection) row[offset + 2];
            long count = ((Number) row[offset + 3]).longValue();
            BigDecimal sum = (BigDecimal) row[offset + 4];
            BigDecimal[] bucket = a.byEvent.computeIfAbsent(type,
                    k -> new BigDecimal[]{BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO});
            a.count += count;
            bucket[2] = bucket[2].add(BigDecimal.valueOf(count));
            if (direction == LedgerDirection.CREDIT) {
                a.credits = a.credits.add(sum);
                bucket[0] = bucket[0].add(sum);
                if (type.isSale()) {
                    a.sales = a.sales.add(sum);
                }
            } else {
                a.debits = a.debits.add(sum);
                bucket[1] = bucket[1].add(sum);
                if (type == LedgerEventType.REVERSAL && reversed != null && reversed.isSale()) {
                    a.sales = a.sales.subtract(sum);
                }
            }
        }
        return a;
    }

    private static final class Aggregate {
        BigDecimal credits = BigDecimal.ZERO;
        BigDecimal debits = BigDecimal.ZERO;
        BigDecimal sales = BigDecimal.ZERO;
        long count;
        final Map<LedgerEventType, BigDecimal[]> byEvent = new EnumMap<>(LedgerEventType.class);
    }

    private List<LedgerEntryResponse> toResponses(List<LedgerEntryEntity> entries, boolean withNames) {
        if (entries.isEmpty()) {
            return List.of();
        }
        Set<UUID> reversed = repository.findReversedIds(entries.stream().map(LedgerEntryEntity::getId).toList());
        Map<UUID, String> names = withNames
                ? names(new HashSet<>(entries.stream().map(LedgerEntryEntity::getEnteredBy)
                        .filter(java.util.Objects::nonNull).toList()))
                : Map.of();
        return entries.stream()
                .map(e -> toResponse(e, reversed.contains(e.getId()), names.get(e.getEnteredBy())))
                .toList();
    }

    private LedgerEntryResponse toResponse(LedgerEntryEntity e, boolean reversed, String name) {
        return LedgerEntryResponse.from(e, reversed, name);
    }

    private Map<UUID, String> names(Collection<UUID> ids) {
        Map<UUID, String> names = new HashMap<>();
        List<UUID> known = ids.stream().filter(java.util.Objects::nonNull).toList();
        if (known.isEmpty()) {
            return names;
        }
        for (UserEntity u : userRepository.findAllById(known)) {
            names.put(u.getId(), ((u.getFirstName() == null ? "" : u.getFirstName()) + " "
                    + (u.getLastName() == null ? "" : u.getLastName())).trim());
        }
        return names;
    }

    /** A half-open [from, to) instant window covering whole Asia/Kolkata days. */
    private record Window(Instant from, Instant to) {
        static Window of(LocalDate firstDay, LocalDate lastDay) {
            return new Window(firstDay.atStartOfDay(TimeSupport.IST).toInstant(),
                    lastDay.plusDays(1).atStartOfDay(TimeSupport.IST).toInstant());
        }
    }
}
