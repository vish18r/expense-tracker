package com.expensetracker.api.rest.profile;

import com.expensetracker.api.rest.profile.dto.ProfileResponse;
import com.expensetracker.api.rest.profile.dto.ProfileUpdateRequest;
import com.expensetracker.api.rest.profile.dto.StatsResponse;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import com.expensetracker.core.service.profile.ProfileService;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/me")
public class ProfileController {

    private final ProfileService profileService;
    private final CurrentUserResolver currentUserResolver;

    public ProfileController(ProfileService profileService, CurrentUserResolver currentUserResolver) {
        this.profileService = profileService;
        this.currentUserResolver = currentUserResolver;
    }

    @GetMapping(path = "/profile", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<ProfileResponse> profile(Authentication authentication) {
        return ResponseEntity.ok(profileService.profile(currentUserResolver.resolve(authentication)));
    }

    @PutMapping(path = "/profile", consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<ProfileResponse> update(@Valid @RequestBody ProfileUpdateRequest request,
                                                   Authentication authentication) {
        return ResponseEntity.ok(profileService.updateName(
                currentUserResolver.resolve(authentication).getId(), request.name()));
    }

    @GetMapping(path = "/stats", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<StatsResponse> stats(Authentication authentication) {
        return ResponseEntity.ok(profileService.stats(currentUserResolver.resolve(authentication)));
    }
}
