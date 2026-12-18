package com.expensetracker.api.rest.collection.dto;

/** applied: rows created or updated. unchanged: rows the server already had at the same or a newer version. */
public record PushCollectionResponse(int applied, int unchanged) {}
