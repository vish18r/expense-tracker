package com.expensetracker.api.rest.transaction.dto;

import com.expensetracker.domain.entity.transaction.TransactionEntity;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Response DTO for transaction data returned to API consumers.
 */
public record TransactionResponse(
        UUID id,
        UUID categoryId,
        String type,
        BigDecimal amount,
        String note,
        String payment,
        LocalDate transactionDate,
        Instant createdAt,
        Instant updatedAt
) {

    /**
     * Builds a {@link TransactionResponse} from a {@link TransactionEntity} entity.
     *
     * @param transaction the source entity
     * @return the mapped response DTO
     */
    public static TransactionResponse from(TransactionEntity transaction) {
        return new TransactionResponse(
                transaction.getId(), transaction.getCategoryId(), transaction.getType(),
                transaction.getAmount(), transaction.getNote(), transaction.getPayment(),
                transaction.getTransactionDate(), transaction.getCreatedAt(), transaction.getUpdatedAt()
        );
    }
}
