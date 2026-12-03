package com.expensetracker.common.util;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;

/**
 * Builds a bounded {@link Pageable} for every list endpoint: page size is clamped to
 * [1, MAX_SIZE] regardless of what the caller requests, so a client can never force an
 * unbounded (effectively full-table-scan) query by passing a huge {@code size}.
 */
public final class PageRequestSupport {

    public static final int DEFAULT_SIZE = 20;
    public static final int MAX_SIZE = 100;

    private PageRequestSupport() {
    }

    public static Pageable of(int page, int size) {
        int boundedPage = Math.max(page, 0);
        int boundedSize = Math.min(Math.max(size, 1), MAX_SIZE);
        return PageRequest.of(boundedPage, boundedSize);
    }
}
