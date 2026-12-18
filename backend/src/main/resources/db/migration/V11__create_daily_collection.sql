-- Daily collection (Paytm for Business payments and cash sales), owned by the server so it survives
-- uninstalling the app. Brand-new table: nothing existing is altered and nothing is dropped.
-- (user_id, fingerprint) is the identity a payment is uploaded under, so a retry never makes a second row.
CREATE TABLE IF NOT EXISTS daily_collection (
    id           UUID                     NOT NULL PRIMARY KEY,
    user_id      UUID                     NOT NULL,
    client_id    UUID                     NOT NULL,
    fingerprint  VARCHAR(200)             NOT NULL,
    source       VARCHAR(20)              NOT NULL,
    amount_paise BIGINT                   NOT NULL,
    payer_name   VARCHAR(200)             NOT NULL,
    event_type   VARCHAR(40)              NOT NULL,
    occurred_at  TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at   TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at   TIMESTAMP WITH TIME ZONE NOT NULL,
    deleted_at   TIMESTAMP WITH TIME ZONE,
    CONSTRAINT uk_daily_collection_user_fingerprint UNIQUE (user_id, fingerprint)
);
CREATE INDEX IF NOT EXISTS idx_daily_collection_user_occurred ON daily_collection (user_id, occurred_at);
CREATE INDEX IF NOT EXISTS idx_daily_collection_user_updated ON daily_collection (user_id, updated_at, id);
CREATE INDEX IF NOT EXISTS idx_daily_collection_user_client ON daily_collection (user_id, client_id);
