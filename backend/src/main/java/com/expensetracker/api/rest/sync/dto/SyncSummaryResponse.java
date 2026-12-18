package com.expensetracker.api.rest.sync.dto;

import com.expensetracker.api.rest.collection.dto.TableSummary;
import java.time.Instant;

/** Per-table totals the phone compares with its local data ("Verify cloud backup"). */
public record SyncSummaryResponse(TableSummary transactions, TableSummary categories,
                                  TableSummary dailyCollection, TableSummary capturedPayments,
                                  Instant serverTime) {}
