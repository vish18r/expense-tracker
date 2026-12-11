package com.expensetracker.api.rest.auth;

import com.expensetracker.api.rest.auth.dto.GoogleAuthRequest;
import com.expensetracker.api.rest.auth.dto.MessageResponse;
import com.expensetracker.api.rest.auth.dto.TokenResponse;
import com.expensetracker.core.service.auth.GoogleAuthResult;
import com.expensetracker.core.service.auth.GoogleAuthService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST controller for Google sign-in.
 */
@RestController
@RequestMapping("/api/auth")
public class GoogleAuthController {

    private final GoogleAuthService googleAuthService;

    public GoogleAuthController(GoogleAuthService googleAuthService) {
        this.googleAuthService = googleAuthService;
    }

    /**
     * @return 200 with a {@link TokenResponse}, 401 on an invalid token, or 501 if not configured
     */
    @PostMapping(path = "/google",
            produces = MediaType.APPLICATION_JSON_VALUE,
            consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> google(@Valid @RequestBody GoogleAuthRequest request) {
        GoogleAuthResult result = googleAuthService.signIn(request.idToken());

        if (result.isNotConfigured()) {
            return ResponseEntity.status(HttpStatus.NOT_IMPLEMENTED)
                    .body(new MessageResponse("Google sign-in is not configured"));
        }
        if (result.isInvalid()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(new MessageResponse("Invalid Google sign-in token"));
        }
        return ResponseEntity.ok(new TokenResponse(result.token()));
    }
}
