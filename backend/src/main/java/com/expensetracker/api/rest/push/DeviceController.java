package com.expensetracker.api.rest.push;


import com.expensetracker.domain.entity.push.DeviceTokenEntity;
import com.expensetracker.domain.repository.push.DeviceTokenRepository;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import com.expensetracker.api.rest.auth.dto.MessageResponse;
import com.expensetracker.api.rest.push.dto.RegisterDeviceRequest;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/**
 * REST controller for registering a device's FCM token against the authenticated user.
 */
@RestController
@RequestMapping("/api/devices")
public class DeviceController {

    private final DeviceTokenRepository deviceTokenRepository;
    private final CurrentUserResolver currentUserResolver;

    /**
     * Creates the controller with its dependencies.
     *
     * @param deviceTokenRepository repository for persisted device tokens
     * @param currentUserResolver   resolver used to identify the authenticated user
     */
    public DeviceController(DeviceTokenRepository deviceTokenRepository, CurrentUserResolver currentUserResolver) {
        this.deviceTokenRepository = deviceTokenRepository;
        this.currentUserResolver = currentUserResolver;
    }

    /**
     * Registers (or re-registers) a device's FCM token for the authenticated user.
     *
     * @param request        the device token to register
     * @param authentication the request's authentication
     * @return 200 with a confirmation message
     */
    @PostMapping("/register")
    public ResponseEntity<MessageResponse> register(@Valid @RequestBody RegisterDeviceRequest request,
                                                     Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();

        DeviceTokenEntity deviceToken = deviceTokenRepository.findByToken(request.token())
                .orElseGet(() -> new DeviceTokenEntity(userId, request.token()));

        if (!deviceToken.getUserId().equals(userId)) {
            deviceToken = new DeviceTokenEntity(userId, request.token());
        }

        deviceTokenRepository.save(deviceToken);
        return ResponseEntity.ok(new MessageResponse("Device registered."));
    }
}
