package com.expensetracker.api.rest.account.dto;

import com.expensetracker.domain.entity.account.TransferEntity;

import java.math.BigDecimal;
import java.util.UUID;

public record TransferResponse(UUID id, UUID fromAccountId, UUID toAccountId, BigDecimal amount, String transferDate, String note) {

    public static TransferResponse from(TransferEntity transfer) {
        return new TransferResponse(
                transfer.getId(),
                transfer.getFromAccountId(),
                transfer.getToAccountId(),
                transfer.getAmount(),
                transfer.getTransferDate().toString(),
                transfer.getNote()
        );
    }
}
