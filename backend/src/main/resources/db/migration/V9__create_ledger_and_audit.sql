-- Collection ledger (append-only) and admin audit log. Brand-new, empty tables: nothing existing is altered.
-- No foreign keys, matching the other tables (rows reference users by plain user id).

-- Gapless entry numbers: a single counter row that is locked (SELECT ... FOR UPDATE) inside the same
-- transaction that inserts the entry. A database SEQUENCE can leave gaps when a transaction rolls back,
-- so it is deliberately not used.
CREATE TABLE IF NOT EXISTS ledger_counter (
    id          INTEGER NOT NULL PRIMARY KEY,
    last_number BIGINT  NOT NULL
);
INSERT INTO ledger_counter (id, last_number) VALUES (1, 0) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS ledger_entries (
    id                  UUID                     NOT NULL PRIMARY KEY,
    entry_number        BIGINT                   NOT NULL,
    occurred_at         TIMESTAMP WITH TIME ZONE NOT NULL,
    payer_name          VARCHAR(200),
    amount              NUMERIC(15, 2)           NOT NULL,
    direction           VARCHAR(255)             NOT NULL,
    event_type          VARCHAR(255)             NOT NULL,
    source              VARCHAR(255)             NOT NULL,
    -- Nullable on purpose: deleting an account anonymises its entries (entered_by -> NULL) and keeps the money record.
    entered_by          UUID,
    note                VARCHAR(500),
    idempotency_key     VARCHAR(100)             NOT NULL,
    reverses_entry_id   UUID,
    reversed_event_type VARCHAR(255),
    reversal_reason     VARCHAR(500),
    created_at          TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uk_ledger_entry_number UNIQUE (entry_number),
    CONSTRAINT uk_ledger_idempotency_key UNIQUE (idempotency_key),
    CONSTRAINT uk_ledger_reverses_entry UNIQUE (reverses_entry_id),
    CONSTRAINT ck_ledger_amount_positive CHECK (amount > 0)
);
CREATE INDEX IF NOT EXISTS idx_ledger_occurred_at ON ledger_entries (occurred_at);
CREATE INDEX IF NOT EXISTS idx_ledger_entered_by_occurred ON ledger_entries (entered_by, occurred_at);

CREATE TABLE IF NOT EXISTS audit_log (
    id          UUID                     NOT NULL PRIMARY KEY,
    occurred_at TIMESTAMP WITH TIME ZONE NOT NULL,
    actor_id    UUID,
    action      VARCHAR(100)             NOT NULL,
    target_id   UUID,
    detail      VARCHAR(500),
    ip_address  VARCHAR(64)
);
CREATE INDEX IF NOT EXISTS idx_audit_log_occurred_at ON audit_log (occurred_at);
