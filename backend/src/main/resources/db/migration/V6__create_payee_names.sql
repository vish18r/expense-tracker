-- Per-user display names for raw payee strings. Brand-new, empty table: nothing existing is
-- altered. raw_key is lower(trim(raw)); (user_id, raw_key) is unique so a payee has one name.
-- The unique constraint's leading user_id column also serves per-user lookups, so no extra index.
CREATE TABLE IF NOT EXISTS payee_names (
    id           UUID                     NOT NULL PRIMARY KEY,
    user_id      UUID                     NOT NULL,
    raw_key      VARCHAR(200)             NOT NULL,
    raw          VARCHAR(200)             NOT NULL,
    display_name VARCHAR(100)             NOT NULL,
    updated_at   TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uk_payee_names_user_raw_key UNIQUE (user_id, raw_key)
);
