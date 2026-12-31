package com.expensetracker.api.rest.admin;

import com.expensetracker.api.rest.admin.dto.CreateAppReleaseRequest;
import com.expensetracker.core.service.release.AppReleaseNotifier;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Super-admin only, same guard as the other admin controllers. Announces a release once per version. */
@RestController
@RequestMapping("/api/admin/app-releases")
@PreAuthorize("hasRole('SUPER_ADMIN')")
public class AppReleaseAdminController {

    private final AppReleaseNotifier appReleaseNotifier;

    public AppReleaseAdminController(AppReleaseNotifier appReleaseNotifier) {
        this.appReleaseNotifier = appReleaseNotifier;
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<AppReleaseNotifier.Result> announce(@Valid @RequestBody CreateAppReleaseRequest request) {
        AppReleaseNotifier.Result result = appReleaseNotifier.releaseNotice(
                request.version(), request.title(), request.body());
        return ResponseEntity.status(HttpStatus.OK).body(result);
    }
}
