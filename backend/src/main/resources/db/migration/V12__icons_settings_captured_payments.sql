-- Saves phone-only data on the server so an uninstall loses nothing. Only ADD and CREATE, nothing dropped.
ALTER TABLE categories ADD COLUMN IF NOT EXISTS icon VARCHAR(40);

-- Reminder settings (one row per user).
CREATE TABLE IF NOT EXISTS user_settings (
    user_id          UUID                     NOT NULL PRIMARY KEY,
    reminder_enabled BOOLEAN                  NOT NULL DEFAULT FALSE,
    reminder_hour    INTEGER                  NOT NULL DEFAULT 20,
    reminder_minute  INTEGER                  NOT NULL DEFAULT 0,
    updated_at       TIMESTAMP WITH TIME ZONE NOT NULL
);

-- Captured Paytm payments. Parsed fields and a fingerprint only: no raw notification text is stored.
CREATE TABLE IF NOT EXISTS captured_payments (
    id           UUID                     NOT NULL PRIMARY KEY,
    user_id      UUID                     NOT NULL,
    client_id    UUID                     NOT NULL,
    fingerprint  VARCHAR(200)             NOT NULL,
    type         VARCHAR(20)              NOT NULL,
    amount_paise BIGINT                   NOT NULL,
    merchant     VARCHAR(200)             NOT NULL,
    occurred_at  TIMESTAMP WITH TIME ZONE NOT NULL,
    imported     BOOLEAN                  NOT NULL DEFAULT FALSE,
    created_at   TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at   TIMESTAMP WITH TIME ZONE NOT NULL,
    deleted_at   TIMESTAMP WITH TIME ZONE,
    CONSTRAINT uk_captured_payments_user_fingerprint UNIQUE (user_id, fingerprint),
    CONSTRAINT uk_captured_payments_user_client UNIQUE (user_id, client_id)
);
CREATE INDEX IF NOT EXISTS idx_captured_payments_user_updated ON captured_payments (user_id, updated_at, id);
