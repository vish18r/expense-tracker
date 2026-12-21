package com.expensetracker;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@MappedSuperclass
class KhataFields {
    @Id UUID id;
    UUID clientId, ownerAdminId, addedBy;
    String partyName, itemName, deletedReason;
    @Column(length=500) String note;
    long amountPaise;
    Instant occurredAt, createdAt, updatedAt, deletedAt;
    int revision;
}

@Entity
@Table(name="khata_entries",uniqueConstraints=@UniqueConstraint(columnNames={"added_by","client_id"}))
class KhataEntry extends KhataFields {}

@Entity
@Table(name="khata_entry_revisions")
class KhataRevision extends KhataFields {
    UUID entryId, actorId;
    String action, reason;
    Instant changedAt;
}