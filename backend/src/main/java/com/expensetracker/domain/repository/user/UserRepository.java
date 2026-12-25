package com.expensetracker.domain.repository.user;


import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.entity.user.UserRole;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * @author
 * @version 1.0
 */
public interface UserRepository extends JpaRepository<UserEntity, UUID>, org.springframework.data.jpa.repository.JpaSpecificationExecutor<UserEntity> {

    /**
     * Finds a user by email, ignoring case.
     *
     * @param email the email to search for
     * @return the matching user, if any
     */
    Optional<UserEntity> findByEmailIgnoreCase(String email);

    /**
     * Finds a user by phone number.
     *
     * @param phoneNumber the phone number to search for
     * @return the matching user, if any
     */
    Optional<UserEntity> findByPhoneNumber(String phoneNumber);

    /**
     * Finds all users who have email reminders turned on with a verified reminder-email address,
     * for the daily reminder job.
     *
     * @return matching users
     */
    List<UserEntity> findByEmailReminderTrueAndReminderEmailVerifiedTrue();

    long countByRoleAndEnabledTrue(UserRole role);

    boolean existsByRole(UserRole role);
}
