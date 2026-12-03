package com.expensetracker.core.service.account;

import com.expensetracker.api.rest.account.dto.TransferRequest;
import com.expensetracker.api.rest.account.dto.TransferResponse;
import com.expensetracker.domain.entity.account.TransferEntity;
import com.expensetracker.domain.repository.account.AccountRepository;
import com.expensetracker.domain.repository.account.TransferRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

/**
 * Service layer for moving money between two of the user's own accounts.
 */
@Service
public class TransferService {

    private final AccountRepository accountRepository;
    private final TransferRepository transferRepository;

    public TransferService(AccountRepository accountRepository, TransferRepository transferRepository) {
        this.accountRepository = accountRepository;
        this.transferRepository = transferRepository;
    }

    /**
     * Creates a transfer between two of the user's accounts, after checking both belong to the
     * user and are distinct.
     *
     * @param userId  the owning user's id
     * @param request the transfer's fields
     * @return {@link TransferResult} with the created transfer, or why it was rejected
     */
    @Transactional
    public TransferResult create(UUID userId, TransferRequest request) {
        if (request.fromAccountId().equals(request.toAccountId())) {
            return TransferResult.rejectedSameAccount();
        }

        boolean fromExists = accountRepository.findByIdAndUserId(request.fromAccountId(), userId).isPresent();
        boolean toExists = accountRepository.findByIdAndUserId(request.toAccountId(), userId).isPresent();
        if (!fromExists || !toExists) {
            return TransferResult.rejectedAccountNotFound();
        }

        TransferEntity transfer = new TransferEntity(userId, request.fromAccountId(), request.toAccountId(),
                request.amount(), request.transferDate(), request.note());
        transferRepository.save(transfer);
        return TransferResult.created(TransferResponse.from(transfer));
    }

    /**
     * Lists the user's transfers, most recent first.
     *
     * @param userId the owning user's id
     * @return the user's transfers
     */
    public List<TransferResponse> list(UUID userId) {
        return transferRepository.findByUserIdAndDeletedFalseOrderByTransferDateDesc(userId).stream()
                .map(TransferResponse::from)
                .toList();
    }
}
