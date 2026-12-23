package com.expensetracker.core.service.auth;


import com.expensetracker.config.JwtAuthenticationFilter;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.repository.user.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

/**
 * Resolves the authenticated {@link UserEntity} entity from the email embedded in the request's JWT.
 */
@Component
public class CurrentUserResolver {

    private final UserRepository userRepository;

    /**
     * Creates the resolver with its repository dependency.
     *
     * @param userRepository repository used to look up the authenticated user
     */
    public CurrentUserResolver(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    /**
     * Resolves the {@link UserEntity} entity for the given authentication.
     *
     * @param authentication the authentication populated by {@link JwtAuthenticationFilter}
     * @return the authenticated user's entity
     * @throws ResponseStatusException 401 if the token's subject no longer maps to a user
     */
    public UserEntity resolve(Authentication authentication) {
        String email = (String) authentication.getPrincipal();
        return com.expensetracker.config.JwtAuthenticationFilter.verifiedRead(authentication)
                .or(() -> userRepository.findByEmailIgnoreCase(email))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "UserEntity not found"));
    }
}
