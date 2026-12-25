package com.expensetracker.api.rest.admin;

import com.expensetracker.api.rest.admin.dto.AdminDeleteUserRequest;
import com.expensetracker.api.rest.admin.dto.AdminUserResponse;
import com.expensetracker.api.rest.auth.dto.MessageResponse;
import com.expensetracker.core.service.account.AccountDeletionService;
import com.expensetracker.domain.entity.user.UserEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import com.expensetracker.api.rest.admin.dto.AuditEntryResponse;
import com.expensetracker.api.rest.admin.dto.CreateStaffRequest;
import com.expensetracker.api.rest.admin.dto.PageResponse;
import com.expensetracker.api.rest.admin.dto.ResetPasswordRequest;
import com.expensetracker.common.util.ClientIp;
import com.expensetracker.common.util.PageRequestSupport;
import com.expensetracker.core.service.admin.AdminUserService;
import com.expensetracker.core.service.audit.AuditService;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import com.expensetracker.api.rest.admin.dto.EditAccountRequest;
import com.expensetracker.domain.entity.user.UserRole;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Super-admin only. Role checks are enforced on the server for every method, not by hiding screens in the app. */
@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('SUPER_ADMIN')")
public class AdminUserController {

    private final AdminUserService adminUserService;
    private final AuditService auditService;
    private final CurrentUserResolver currentUserResolver;
    private final AccountDeletionService accountDeletionService;

    public AdminUserController(AdminUserService adminUserService, AuditService auditService,
                               CurrentUserResolver currentUserResolver,
                               AccountDeletionService accountDeletionService) {
        this.adminUserService = adminUserService;
        this.auditService = auditService;
        this.currentUserResolver = currentUserResolver;
        this.accountDeletionService = accountDeletionService;
    }

    @PostMapping(path = "/users", consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<AdminUserResponse> create(@Valid @RequestBody CreateStaffRequest request,
                                                    Authentication authentication, HttpServletRequest http) {
        UUID actor = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(adminUserService.createStaff(actor, request, ClientIp.of(http)));
    }

    @GetMapping(path = "/users", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<PageResponse<AdminUserResponse>> list(@RequestParam(defaultValue = "0") int page,
                                                                @RequestParam(defaultValue = "50") int size,
                                                                @RequestParam(defaultValue = "") String q,
                                                                @RequestParam(required = false) UserRole role,
                                                                @RequestParam(defaultValue = "") String status,
                                                                @RequestParam(required = false) LocalDate created) {
        return ResponseEntity.ok(PageResponse.of(adminUserService.list(PageRequestSupport.of(page, size), q, role, status, created)));
    }

    @PutMapping("/users/{id}")
    public AdminUserResponse edit(@PathVariable UUID id, @Valid @RequestBody EditAccountRequest input,
                                  Authentication auth, HttpServletRequest http) {
        return adminUserService.edit(currentUserResolver.resolve(auth).getId(), id, input, ClientIp.of(http));
    }

    @PutMapping(path = "/users/{id}/disable", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<AdminUserResponse> disable(@PathVariable UUID id, Authentication authentication,
                                                     HttpServletRequest http) {
        UUID actor = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(adminUserService.setEnabled(actor, id, false, ClientIp.of(http)));
    }

    @PutMapping(path = "/users/{id}/enable", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<AdminUserResponse> enable(@PathVariable UUID id, Authentication authentication,
                                                    HttpServletRequest http) {
        UUID actor = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(adminUserService.setEnabled(actor, id, true, ClientIp.of(http)));
    }

    @PostMapping(path = "/users/{id}/reset-password", consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<AdminUserResponse> resetPassword(@PathVariable UUID id,
                                                           @Valid @RequestBody ResetPasswordRequest request,
                                                           Authentication authentication, HttpServletRequest http) {
        UUID actor = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(adminUserService.resetPassword(actor, id, request.temporaryPassword(), ClientIp.of(http)));
    }

    /** Permanently deletes a user and their data. Needs the super admin's own password and a reason. */
    @DeleteMapping(path = "/users/{id}", consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<MessageResponse> deleteUser(@PathVariable UUID id,
                                                      @Valid @RequestBody AdminDeleteUserRequest request,
                                                      Authentication authentication, HttpServletRequest http) {
        UserEntity admin = currentUserResolver.resolve(authentication);
        accountDeletionService.deleteUserByAdmin(admin, id, request.password(), request.reason(), ClientIp.of(http));
        return ResponseEntity.ok(new MessageResponse("The user and their data were deleted."));
    }

    @GetMapping(path = "/audit", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<PageResponse<AuditEntryResponse>> audit(@RequestParam(defaultValue = "0") int page,
                                                                  @RequestParam(defaultValue = "50") int size) {
        return ResponseEntity.ok(PageResponse.of(
                auditService.list(PageRequestSupport.of(page, size)).map(AuditEntryResponse::from)));
    }
}
