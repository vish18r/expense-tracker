package com.expensetracker.api.rest.receipt.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Text recognized on the phone from a receipt photo; the image itself never reaches the server. */
public record ReceiptParseRequest(@NotBlank @Size(max = 5000) String text) {
}
