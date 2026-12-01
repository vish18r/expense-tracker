package com.expensetracker.domain.repository.group;


import com.expensetracker.domain.entity.group.Group;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

/**
 * @author
 * @version 1.0
 */
public interface GroupRepository extends JpaRepository<Group, UUID> {
}
