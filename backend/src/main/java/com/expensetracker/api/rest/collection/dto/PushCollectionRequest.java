package com.expensetracker.api.rest.collection.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

public record PushCollectionRequest(@NotNull @Size(max = 500) @Valid List<CollectionItem> items) {}
