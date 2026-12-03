package com.expensetracker.domain.repository.user;


import com.expensetracker.domain.entity.user.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * @author
 * @version 1.0
 */
public interface UserRepository extends JpaRepository<User, UUID> {

    /**
     * Finds a user by email, ignoring case.
     *
     * @param email the email to search for
     * @return the matching user, if any
     */
    Optional<User> findByEmailIgnoreCase(String email);

    /**
     * Finds a user by phone number.
     *
     * @param phoneNumber the phone number to search for
     * @return the matching user, if any
     */
    Optional<User> findByPhoneNumber(String phoneNumber);

    /**
     * Finds all users who have email reminders turned on with a verified reminder-email address,
     * for the daily reminder job.
     *
     * @return matching users
     */
    List<User> findByEmailReminderTrueAndReminderEmailVerifiedTrue();
}
