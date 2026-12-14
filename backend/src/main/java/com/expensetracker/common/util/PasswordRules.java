package com.expensetracker.common.util;

/** Password rule for staff and admin accounts: at least 10 characters, with at least one letter and one number. */
public final class PasswordRules {

    public static final int MIN_LENGTH = 10;
    public static final String MESSAGE = "Password must be at least 10 characters and include letters and numbers.";

    private PasswordRules() {
    }

    public static boolean isValid(String password) {
        if (password == null || password.length() < MIN_LENGTH || password.length() > 128) {
            return false;
        }
        boolean letter = false;
        boolean digit = false;
        for (int i = 0; i < password.length(); i++) {
            char c = password.charAt(i);
            if (Character.isLetter(c)) {
                letter = true;
            } else if (Character.isDigit(c)) {
                digit = true;
            }
        }
        return letter && digit;
    }
}
