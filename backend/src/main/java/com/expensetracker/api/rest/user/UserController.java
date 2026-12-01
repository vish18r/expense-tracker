package com.expensetracker.api.rest.user;


import com.expensetracker.config.JwtAuthenticationFilter;
import com.expensetracker.domain.repository.user.UserRepository;
import com.expensetracker.api.rest.user.dto.UserResponse;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST controller exposing the authenticated user's profile.
 * Resolves the caller's identity from the JWT and delegates lookup to {@link UserRepository}.
 */
@RestController
@RequestMapping("/api/auth")
public class UserController {

    private final UserRepository userRepository;

    /**
     * Creates the controller with its repository dependency.
     *
     * @param userRepository repository used to look up the authenticated user
     */
    public UserController(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    /**
     * Returns the profile of the currently authenticated user.
     *
     * @param authentication the authentication populated by {@link com.expensetracker.auth.JwtAuthenticationFilter}
     * @return {@link ResponseEntity} containing the {@link UserResponse}, or 404 if the user no longer exists
     */
    @GetMapping("/me")
    public ResponseEntity<UserResponse> me(Authentication authentication) {
        String email = (String) authentication.getPrincipal();

        return userRepository.findByEmailIgnoreCase(email)
                .map(UserResponse::from)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }
}
