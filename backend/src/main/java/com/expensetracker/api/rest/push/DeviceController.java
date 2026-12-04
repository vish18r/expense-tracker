package com.expensetracker.api.rest.push;


import com.expensetracker.common.util.MessageUtil;
import com.expensetracker.domain.entity.push.DeviceTokenEntity;
import com.expensetracker.domain.repository.push.DeviceTokenRepository;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import com.expensetracker.api.rest.auth.dto.MessageResponse;
import com.expensetracker.api.rest.push.dto.RegisterDeviceRequest;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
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

    private static final Logger logger = LoggerFactory.getLogger(DeviceController.class);

    private final DeviceTokenRepository deviceTokenRepository;
    private final CurrentUserResolver currentUserResolver;
    private final MessageUtil messageUtil;

    /**
     * Creates the controller with its dependencies.
     *
     * @param deviceTokenRepository repository for persisted device tokens
     * @param currentUserResolver   resolver used to identify the authenticated user
     * @param messageUtil           resolver for user-facing response messages
     */
    public DeviceController(DeviceTokenRepository deviceTokenRepository, CurrentUserResolver currentUserResolver,
                            MessageUtil messageUtil) {
        this.deviceTokenRepository = deviceTokenRepository;
        this.currentUserResolver = currentUserResolver;
        this.messageUtil = messageUtil;
    }

    /**
     * Registers (or re-registers) a device's FCM token for the authenticated user.
     *
     * @param request        the device token to register
     * @param authentication the request's authentication
     * @return 200 with a confirmation message
     */
    @PostMapping(path = "/register",
            produces = MediaType.APPLICATION_JSON_VALUE,
            consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<MessageResponse> register(@Valid @RequestBody RegisterDeviceRequest request,
                                                     Authentication authentication) {
        logger.info("--Inside register method--");

        UUID userId = currentUserResolver.resolve(authentication).getId();

        DeviceTokenEntity deviceToken = deviceTokenRepository.findByToken(request.token())
                .orElseGet(() -> DeviceTokenEntity.builder().userId(userId).token(request.token()).build());

        if (!deviceToken.getUserId().equals(userId)) {
            deviceToken = DeviceTokenEntity.builder().userId(userId).token(request.token()).build();
        }

        deviceTokenRepository.save(deviceToken);
        return ResponseEntity.status(HttpStatus.OK).body(new MessageResponse(messageUtil.get("device.registered")));
    }
}
