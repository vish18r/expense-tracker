package com.expensetracker.domain.repository.push;


import com.expensetracker.domain.entity.push.DeviceTokenEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * @author
 * @version 1.0
 */
public interface DeviceTokenRepository extends JpaRepository<DeviceTokenEntity, UUID> {

    /**
     * Finds all device tokens registered for the given user.
     *
     * @param userId the owning user's id
     * @return the user's registered device tokens
     */
    List<DeviceTokenEntity> findByUserId(UUID userId);

    /**
     * Finds a device token registration by its token value, regardless of owner.
     *
     * @param token the FCM device token
     * @return the matching registration, if any
     */
    Optional<DeviceTokenEntity> findByToken(String token);
}
