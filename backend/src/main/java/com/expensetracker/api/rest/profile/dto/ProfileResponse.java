package com.expensetracker.api.rest.profile.dto;

public record ProfileResponse(String email, String name, String firstName, String lastName,
                              String phoneNumber, String initials, Long avatarVersion) {
}
