package com.expensetracker.core.service.ledger;

import com.expensetracker.api.rest.ledger.dto.LedgerEntryRequest;
import com.expensetracker.core.service.audit.AuditService;
import com.expensetracker.domain.entity.ledger.LedgerCounterEntity;
import com.expensetracker.domain.entity.ledger.LedgerDirection;
import com.expensetracker.domain.entity.ledger.LedgerEntryEntity;
import com.expensetracker.domain.entity.ledger.LedgerEventType;
import com.expensetracker.domain.entity.ledger.LedgerSource;
import com.expensetracker.domain.repository.ledger.LedgerCounterRepository;
import com.expensetracker.domain.repository.ledger.LedgerEntryRepository;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * The only place that inserts ledger entries. Every public method runs in ONE database transaction: the gapless
 * entry number (a locked counter row), the entry itself and its audit record are saved together or not at all.
 * Entries are never updated or deleted; a correction is a REVERSAL entry plus a new entry.
 */
@Service
public class LedgerWriter {

    private static final long MAX_FUTURE_SECONDS = 300;

    private final LedgerEntryRepository entryRepository;
    private final LedgerCounterRepository counterRepository;
    private final AuditService auditService;

    public LedgerWriter(LedgerEntryRepository entryRepository, LedgerCounterRepository counterRepository,
                        AuditService auditService) {
        this.entryRepository = entryRepository;
        this.counterRepository = counterRepository;
        this.auditService = auditService;
    }

    /** Result of an add: the entry, and whether it was newly created (false = an earlier request with the same key). */
    public record Added(LedgerEntryEntity entry, boolean created) {
    }

    @Transactional
    public Added add(UUID actorId, LedgerEntryRequest request, String ip) {
        var existing = entryRepository.findByIdempotencyKey(request.idempotencyKey());
        if (existing.isPresent()) {
            return new Added(existing.get(), false);
        }
        LedgerEntryEntity entry = append(actorId, actorId, request, null, null, null, ip);
        return new Added(entry, true);
    }

    /** Reinstatement is a new credit, preserving the original staff attribution. */
    @Transactional
    public LedgerEntryEntity reinstate(UUID actor, UUID staff, LedgerEntryRequest request) {
        return append(actor, staff, request, null, null, null, null);
    }

    @Transactional
    public Reversed reverse(UUID actorId, UUID originalId, String reason, LedgerEntryRequest correction, String ip) {
        LedgerEntryEntity original = entryRepository.findById(originalId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Ledger entry not found"));
        if (original.getEventType() == LedgerEventType.REVERSAL) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A reversal cannot be reversed");
        }
        if (entryRepository.existsByReversesEntryId(original.getId())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This entry has already been reversed");
        }
        // A reversal (and its correction) belong to the same staff member and the same moment as the original, so
        // that day totals and per-user totals net out correctly; the admin who did it is recorded in the audit log.
        UUID owner = original.getEnteredBy() != null ? original.getEnteredBy() : actorId;
        LedgerEntryRequest reversalRequest = new LedgerEntryRequest(LedgerEventType.REVERSAL, original.getAmount(),
                original.getPayerName(), "Reversal of entry #" + original.getEntryNumber(), original.getOccurredAt(),
                original.getDirection().opposite(), LedgerSource.MANUAL, "reversal:" + original.getId());
        LedgerEntryEntity reversal = append(actorId, owner, reversalRequest, original.getId(), original.getEventType(),
                reason, ip);
        LedgerEntryEntity corrected = null;
        if (correction != null) {
            var existing = entryRepository.findByIdempotencyKey(correction.idempotencyKey());
            LedgerEntryRequest dated = correction.occurredAt() != null ? correction : new LedgerEntryRequest(
                    correction.eventType(), correction.amount(), correction.payerName(), correction.note(),
                    original.getOccurredAt(), correction.direction(), correction.source(), correction.idempotencyKey());
            corrected = existing.orElseGet(() -> append(actorId, owner, dated, null, null, null, ip));
        }
        auditService.record(actorId, "LEDGER_ENTRY_REVERSED", original.getId(),
                "entry #" + original.getEntryNumber() + ", reason: " + reason, ip);
        return new Reversed(reversal, corrected);
    }

    /** Result of a reversal: the REVERSAL entry and the optional corrected entry. */
    public record Reversed(LedgerEntryEntity reversal, LedgerEntryEntity corrected) {
    }

    private LedgerEntryEntity append(UUID actorId, UUID enteredBy, LedgerEntryRequest request, UUID reversesEntryId,
                                     LedgerEventType reversedEventType, String reversalReason, String ip) {
        LedgerEventType eventType = request.eventType();
        LedgerDirection direction = resolveDirection(eventType, request.direction());
        LedgerSource source = request.source() == null ? LedgerSource.MANUAL : request.source();
        if (source == LedgerSource.PAYTM_BUSINESS && eventType != LedgerEventType.UPI_SALE) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A Paytm Business capture is always a UPI sale");
        }
        Instant now = Instant.now();
        Instant occurredAt = (request.occurredAt() == null ? now : request.occurredAt()).truncatedTo(ChronoUnit.SECONDS);
        if (occurredAt.isAfter(now.plusSeconds(MAX_FUTURE_SECONDS))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "occurredAt cannot be in the future");
        }

        // Lock the counter row until this transaction ends: numbers are handed out one at a time and a
        // rolled-back entry never burns one.
        LedgerCounterEntity counter = counterRepository.lockById(LedgerCounterEntity.SINGLETON_ID)
                .orElseGet(() -> counterRepository.saveAndFlush(new LedgerCounterEntity(LedgerCounterEntity.SINGLETON_ID, 0)));
        long number = counter.getLastNumber() + 1;
        counter.setLastNumber(number);
        counterRepository.saveAndFlush(counter);

        LedgerEntryEntity entry = entryRepository.saveAndFlush(LedgerEntryEntity.builder()
                .entryNumber(number)
                .occurredAt(occurredAt)
                .payerName(blankToNull(request.payerName()))
                .amount(request.amount().setScale(2, java.math.RoundingMode.HALF_UP))
                .direction(direction)
                .eventType(eventType)
                .source(source)
                .enteredBy(enteredBy)
                .note(blankToNull(request.note()))
                .idempotencyKey(request.idempotencyKey())
                .reversesEntryId(reversesEntryId)
                .reversedEventType(reversedEventType)
                .reversalReason(reversalReason)
                .build());
        if (reversesEntryId == null) {
            auditService.record(actorId, "LEDGER_ENTRY_ADDED", entry.getId(),
                    "entry #" + number + " " + eventType, ip);
        }
        return entry;
    }

    private static LedgerDirection resolveDirection(LedgerEventType type, LedgerDirection requested) {
        LedgerDirection derived = switch (type) {
            case UPI_SALE, CASH_SALE -> LedgerDirection.CREDIT;
            case SETTLEMENT, REFUND, EXPENSE -> LedgerDirection.DEBIT;
            case OTHER, REVERSAL -> null;
        };
        if (derived == null) {
            if (requested == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "direction is required for " + type);
            }
            return requested;
        }
        if (requested != null && requested != derived) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, type + " is always " + derived);
        }
        return derived;
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
