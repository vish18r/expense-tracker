package com.expensetracker.domain.repository.ledger;

import com.expensetracker.domain.entity.ledger.LedgerCounterEntity;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

public interface LedgerCounterRepository extends Repository<LedgerCounterEntity, Integer> {

    LedgerCounterEntity saveAndFlush(LedgerCounterEntity counter);

    /** SELECT ... FOR UPDATE: held until the surrounding transaction commits or rolls back. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM LedgerCounterEntity c WHERE c.id = :id")
    Optional<LedgerCounterEntity> lockById(@Param("id") int id);
}
