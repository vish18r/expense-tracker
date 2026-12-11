-- Savings goals per user. Brand-new, empty table: nothing existing is altered, so this is safe
-- to run live. No foreign key, matching the other tables (rows reference users by plain user_id).
CREATE TABLE IF NOT EXISTS goals (
    id            UUID                     NOT NULL PRIMARY KEY,
    user_id       UUID                     NOT NULL,
    name          VARCHAR(100)             NOT NULL,
    icon          VARCHAR(30)              NOT NULL,
    target_amount NUMERIC(15, 2)           NOT NULL,
    saved_amount  NUMERIC(15, 2)           NOT NULL DEFAULT 0,
    target_date   DATE,
    created_at    TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at    TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_goals_user_id ON goals (user_id);
