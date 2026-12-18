package com.expensetracker.api.rest.collection.dto;

import java.math.BigDecimal;
import java.time.Instant;

/** Live (not deleted) rows of one table: how many, the sum of their amounts, and the newest change. */
public record TableSummary(long count, BigDecimal sum, Instant lastUpdatedAt) {}
