package com.expensetracker.api.rest.sync.dto;

import java.time.Instant;
import java.util.UUID;

/**
 * A single category record as sent by or returned to a syncing client.
 * {@code id} is null on push for a brand-new local record; the server assigns one.
 */
public record CategorySyncItem(
        UUID id,
        String name,
        String type,
        boolean deleted,
        Instant updatedAt,
        String icon
) {
}
