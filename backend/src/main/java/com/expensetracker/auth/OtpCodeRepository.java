package com.expensetracker.auth;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * @author
 * @version 1.0
 */
public interface OtpCodeRepository extends JpaRepository<OtpCode, UUID> {

    /**
     * Finds the most recently created, unused OTP code for the given email.
     *
     * @param email the email to search for
     * @return the latest unused OTP code, if any
     */
    Optional<OtpCode> findTopByEmailIgnoreCaseAndUsedFalseOrderByCreatedAtDesc(String email);

    /**
     * Finds all OTP codes created for the given email since the given instant.
     *
     * @param email the email to search for
     * @param after the lower bound (exclusive) on creation time
     * @return matching OTP codes
     */
    List<OtpCode> findByEmailIgnoreCaseAndCreatedAtAfter(String email, Instant after);
}
