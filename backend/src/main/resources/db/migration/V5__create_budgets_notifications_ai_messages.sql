-- New tables for budgets, notifications and the AI chat transcript. Production runs with
-- ddl-auto=validate, so these must exist (matching the entities) before the new code starts.
-- All three are brand-new and empty: nothing existing is altered, so this is safe to run live.
-- No foreign keys, matching the other tables (rows reference users by plain user_id).

CREATE TABLE IF NOT EXISTS budgets (
    id            UUID                     NOT NULL PRIMARY KEY,
    user_id       UUID                     NOT NULL,
    category      VARCHAR(255)             NOT NULL,
    monthly_limit NUMERIC(15, 2)           NOT NULL,
    created_at    TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at    TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uk_budgets_user_category UNIQUE (user_id, category)
);

CREATE TABLE IF NOT EXISTS notifications (
    id          UUID                     NOT NULL PRIMARY KEY,
    user_id     UUID                     NOT NULL,
    type        VARCHAR(255)             NOT NULL,
    title       VARCHAR(255)             NOT NULL,
    body        VARCHAR(1000)            NOT NULL,
    action_type VARCHAR(255),
    dedup_key   VARCHAR(255)             NOT NULL,
    created_at  TIMESTAMP WITH TIME ZONE NOT NULL,
    read_at     TIMESTAMP WITH TIME ZONE,
    CONSTRAINT uk_notifications_user_dedup UNIQUE (user_id, dedup_key)
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications (user_id, created_at);

CREATE TABLE IF NOT EXISTS ai_messages (
    id         UUID                     NOT NULL PRIMARY KEY,
    user_id    UUID                     NOT NULL,
    role       VARCHAR(255)             NOT NULL,
    content    VARCHAR(4000)            NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ai_messages_user_created ON ai_messages (user_id, created_at);
