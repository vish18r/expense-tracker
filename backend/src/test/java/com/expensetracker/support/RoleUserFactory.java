package com.expensetracker.support;

import com.expensetracker.core.service.auth.JwtService;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.entity.user.UserRole;
import com.expensetracker.domain.repository.user.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Component;

/** Test helper: creates verified users with a given role and password, and issues their JWTs. */
@Component
public class RoleUserFactory {

    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private JwtService jwtService;

    public UserEntity create(String email, String phone, UserRole role, String rawPassword, boolean mustChange) {
        UserEntity user = UserEntity.builder()
                .email(email)
                .phoneNumber(phone)
                .firstName("Test")
                .lastName(role.name())
                .role(role)
                .mustChangePassword(mustChange)
                .build();
        user.setVerified(true);
        user.setPasswordHash(rawPassword == null ? null : encoder.encode(rawPassword));
        return userRepository.save(user);
    }

    public UserEntity create(String email, UserRole role) {
        return create(email, null, role, "Fake-Password-123", false);
    }

    public String bearer(UserEntity user) {
        return "Bearer " + jwtService.generateToken(user.getEmail());
    }
}
