package com.expensetracker.support;

import com.expensetracker.core.service.auth.JwtService;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.repository.user.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Test helper that creates a verified user and issues a matching JWT, so tests can
 * authenticate as a specific user without going through the full OTP flow.
 */
@Component
public class TestUserFactory {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private JwtService jwtService;

    /**
     * Creates (or reuses) a verified user for the given email and returns a bearer token for it.
     *
     * @param email the user's email
     * @return a JWT authenticating as that user
     */
    public String createUserAndToken(String email) {
        UserEntity user = userRepository.findByEmailIgnoreCase(email).orElseGet(() -> {
            UserEntity created = UserEntity.builder().email(email).build();
            created.setVerified(true);
            return userRepository.save(created);
        });
        return jwtService.generateToken(user.getEmail());
    }
}
