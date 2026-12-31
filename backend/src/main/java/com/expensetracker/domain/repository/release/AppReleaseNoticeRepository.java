package com.expensetracker.domain.repository.release;

import com.expensetracker.domain.entity.release.AppReleaseNoticeEntity;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AppReleaseNoticeRepository extends JpaRepository<AppReleaseNoticeEntity, UUID> {

    boolean existsByVersion(String version);
}
