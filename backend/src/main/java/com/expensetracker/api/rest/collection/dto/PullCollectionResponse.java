package com.expensetracker.api.rest.collection.dto;

import java.time.Instant;
import java.util.List;

/** nextCursor is null when this is the last page. Pass it back unchanged to fetch the next page. */
public record PullCollectionResponse(List<CollectionItem> items, String nextCursor, Instant serverTime, java.util.Map<java.util.UUID,String> authors) {}
