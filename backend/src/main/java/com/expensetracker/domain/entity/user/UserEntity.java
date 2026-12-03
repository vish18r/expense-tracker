package com.expensetracker.domain.entity.user;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

/**
 * @author
 * @version 1.0
 */
@Entity
@Table(name = "users", indexes = {
        @Index(name = "idx_users_phone_number", columnList = "phoneNumber")
})
public class UserEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, unique = true)
    private String email;

    private String phoneNumber;

    private String firstName;

    private String lastName;

    private String passwordHash;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private boolean verified;

    @Column(nullable = false, columnDefinition = "boolean default false")
    private boolean emailReminder;

    private String reminderTime;

    private String reminderEmail;

    @Column(nullable = false, columnDefinition = "boolean default false")
    private boolean reminderEmailVerified;

    protected UserEntity() {
    }

    public UserEntity(String email) {
        this.email = email;
        this.createdAt = Instant.now();
        this.verified = false;
        this.emailReminder = false;
        this.reminderTime = "18:00";
        this.reminderEmailVerified = false;
    }

    public UserEntity(String email, String phoneNumber) {
        this(email);
        this.phoneNumber = phoneNumber;
    }

    public UserEntity(String email, String phoneNumber, String firstName, String lastName) {
        this(email, phoneNumber);
        this.firstName = firstName;
        this.lastName = lastName;
    }

    public UUID getId() {
        return id;
    }

    public String getEmail() {
        return email;
    }

    public String getPhoneNumber() {
        return phoneNumber;
    }

    public void setPhoneNumber(String phoneNumber) {
        this.phoneNumber = phoneNumber;
    }

    public String getFirstName() {
        return firstName;
    }

    public void setFirstName(String firstName) {
        this.firstName = firstName;
    }

    public String getLastName() {
        return lastName;
    }

    public void setLastName(String lastName) {
        this.lastName = lastName;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public void setPasswordHash(String passwordHash) {
        this.passwordHash = passwordHash;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public boolean isVerified() {
        return verified;
    }

    public void setVerified(boolean verified) {
        this.verified = verified;
    }

    public boolean isEmailReminder() {
        return emailReminder;
    }

    public void setEmailReminder(boolean emailReminder) {
        this.emailReminder = emailReminder;
    }

    public String getReminderTime() {
        return reminderTime;
    }

    public void setReminderTime(String reminderTime) {
        this.reminderTime = reminderTime;
    }

    public String getReminderEmail() {
        return reminderEmail;
    }

    public boolean isReminderEmailVerified() {
        return reminderEmailVerified;
    }

    /**
     * Sets the verified reminder-email address, also marking it verified. Used only after the
     * OTP ownership check for this address has succeeded. Changing to a different address than
     * the one currently on file resets emailReminder off, so reminders don't silently continue
     * for a newly-changed, not-yet-re-confirmed-as-wanted address.
     *
     * @param reminderEmail the newly verified reminder-email address
     */
    public void setVerifiedReminderEmail(String reminderEmail) {
        if (this.reminderEmail != null && !this.reminderEmail.equalsIgnoreCase(reminderEmail)) {
            this.emailReminder = false;
        }
        this.reminderEmail = reminderEmail;
        this.reminderEmailVerified = true;
    }
}
