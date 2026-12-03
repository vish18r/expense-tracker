package com.expensetracker.domain.repository.group;


import com.expensetracker.domain.entity.group.GroupEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

/**
 * @author
 * @version 1.0
 */
public interface GroupRepository extends JpaRepository<GroupEntity, UUID> {
}
