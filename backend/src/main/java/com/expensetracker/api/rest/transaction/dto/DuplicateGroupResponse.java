package com.expensetracker.api.rest.transaction.dto;

import java.util.List;

/**
 * One group of transactions {@link com.expensetracker.core.service.transaction.TransactionService#listDuplicates}
 * flags for review. {@code kind} is {@code "exact"} for rows that share the same SMS
 * fingerprint (a true repeat import), or {@code "possible_repeat"} for rows that merely share
 * the same amount, date, and note but have different (or no) fingerprints -- a weaker signal the
 * caller should review, never auto-remove. {@code smsFingerprint} is set only for an
 * {@code "exact"} group.
 */
public record DuplicateGroupResponse(String kind, String smsFingerprint, List<TransactionResponse> transactions) {
}
