package com.expensetracker.core.service.payee;

import com.expensetracker.api.rest.payee.dto.PayeeResponse;
import com.expensetracker.domain.entity.payee.PayeeNameEntity;
import com.expensetracker.domain.repository.payee.PayeeNameRepository;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

/** Per-user payee display names, keyed by lower(trim(raw)). */
@Service
public class PayeeService {

    private static final int MAX_LIST = 1000;

    private final PayeeNameRepository payeeNameRepository;

    public PayeeService(PayeeNameRepository payeeNameRepository) {
        this.payeeNameRepository = payeeNameRepository;
    }

    public List<PayeeResponse> list(UUID userId) {
        return payeeNameRepository.findByUserIdOrderByRawKeyAsc(userId, PageRequest.of(0, MAX_LIST)).stream()
                .map(PayeeService::toResponse).toList();
    }

    /** Creates or updates the display name for this raw payee. */
    public PayeeResponse upsert(UUID userId, String raw, String displayName) {
        String trimmedRaw = raw == null ? "" : raw.trim();
        String name = displayName == null ? "" : displayName.trim();
        if (trimmedRaw.isEmpty() || name.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "raw and displayName must not be blank");
        }
        String key = trimmedRaw.toLowerCase(Locale.ROOT);
        try {
            return save(userId, key, trimmedRaw, name);
        } catch (DataIntegrityViolationException raceLost) {
            return save(userId, key, trimmedRaw, name);
        }
    }

    private PayeeResponse save(UUID userId, String key, String raw, String name) {
        PayeeNameEntity entity = payeeNameRepository.findByUserIdAndRawKey(userId, key)
                .orElseGet(() -> PayeeNameEntity.builder().userId(userId).rawKey(key).build());
        entity.setRaw(raw);
        entity.setDisplayName(name);
        entity.setUpdatedAt(Instant.now());
        return toResponse(payeeNameRepository.save(entity));
    }

    private static PayeeResponse toResponse(PayeeNameEntity e) {
        return new PayeeResponse(e.getRaw(), e.getDisplayName(), e.getUpdatedAt());
    }
}
