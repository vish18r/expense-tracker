package com.expensetracker.domain.entity.user;

/** What an account may do. */
public enum UserRole {
    /** Sees and manages everything: all users, the whole ledger, the audit log. */
    SUPER_ADMIN,
    /** Daily-access collection staff; created only by a super admin. Sees only their own ledger entries. */
    STAFF,
    /** A normal self-registered user of the personal expense app (and every pre-existing account). No admin or ledger access. */
    USER, ADMIN, GENERAL_USER
}
