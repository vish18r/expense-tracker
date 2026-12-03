package com.expensetracker.core.service.account;

import com.expensetracker.api.rest.account.dto.AccountResponse;
import com.expensetracker.domain.entity.account.AccountEntity;
import com.expensetracker.domain.repository.account.AccountRepository;
import com.expensetracker.domain.repository.account.TransferRepository;
import com.expensetracker.domain.repository.transaction.TransactionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Service layer for the user's accounts/wallets (e.g. Cash, UPI, a bank account) and their
 * computed running balances.
 */
@Service
public class AccountService {

    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;
    private final TransferRepository transferRepository;

    public AccountService(AccountRepository accountRepository, TransactionRepository transactionRepository,
                           TransferRepository transferRepository) {
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
        this.transferRepository = transferRepository;
    }

    /**
     * Lists the user's accounts with each one's computed running balance.
     *
     * @param userId the owning user's id
     * @return the user's accounts, each with its balance
     */
    public List<AccountResponse> list(UUID userId) {
        return accountRepository.findByUserIdAndDeletedFalse(userId).stream()
                .map(account -> AccountResponse.from(account, computeBalance(account)))
                .toList();
    }

    /**
     * Creates a new account for the user.
     *
     * @param userId         the owning user's id
     * @param name           the account's display name
     * @param openingBalance the balance the account starts with
     * @return the created account, with its (initially just opening) balance
     */
    @Transactional
    public AccountResponse create(UUID userId, String name, BigDecimal openingBalance) {
        AccountEntity account = new AccountEntity(userId, name, openingBalance);
        accountRepository.save(account);
        return AccountResponse.from(account, computeBalance(account));
    }

    /**
     * Updates an existing account's name and/or opening balance.
     *
     * @param userId         the owning user's id
     * @param accountId      the account's id
     * @param name           the new name
     * @param openingBalance the new opening balance
     * @return the updated account, if it exists and belongs to the user
     */
    @Transactional
    public Optional<AccountResponse> update(UUID userId, UUID accountId, String name, BigDecimal openingBalance) {
        return accountRepository.findByIdAndUserId(accountId, userId).map(account -> {
            account.setName(name);
            account.setOpeningBalance(openingBalance);
            accountRepository.save(account);
            return AccountResponse.from(account, computeBalance(account));
        });
    }

    /**
     * Soft-deletes an account owned by the user.
     *
     * @param userId    the owning user's id
     * @param accountId the account's id
     * @return true if the account existed and was deleted
     */
    @Transactional
    public boolean delete(UUID userId, UUID accountId) {
        Optional<AccountEntity> accountOpt = accountRepository.findByIdAndUserId(accountId, userId);
        if (accountOpt.isEmpty()) {
            return false;
        }
        AccountEntity account = accountOpt.get();
        account.markDeleted();
        accountRepository.save(account);
        return true;
    }

    private BigDecimal computeBalance(AccountEntity account) {
        BigDecimal income = nullToZero(transactionRepository.sumAmountByAccount(account.getId(), "income"));
        BigDecimal expense = nullToZero(transactionRepository.sumAmountByAccount(account.getId(), "expense"));
        BigDecimal transfersIn = transferRepository.sumIncomingForAccount(account.getId());
        BigDecimal transfersOut = transferRepository.sumOutgoingForAccount(account.getId());

        return account.getOpeningBalance()
                .add(income)
                .subtract(expense)
                .add(transfersIn)
                .subtract(transfersOut);
    }

    private BigDecimal nullToZero(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }
}
