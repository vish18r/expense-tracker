ALTER TABLE daily_collection ADD COLUMN note VARCHAR(500);
ALTER TABLE daily_collection ADD COLUMN added_by UUID;
ALTER TABLE daily_collection ALTER COLUMN source TYPE VARCHAR(64);
CREATE UNIQUE INDEX uk_daily_user_client ON daily_collection(user_id,client_id);
CREATE INDEX idx_daily_source_time ON daily_collection(user_id,source,occurred_at);
CREATE TABLE collection_sources (
    user_id UUID NOT NULL, client_id UUID NOT NULL, name VARCHAR(60) NOT NULL,
    icon VARCHAR(40) NOT NULL, color VARCHAR(7) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL, deleted_at TIMESTAMP WITH TIME ZONE,
    PRIMARY KEY(user_id,client_id)
);
CREATE INDEX idx_sources_page ON collection_sources(user_id,updated_at,client_id);
CREATE INDEX idx_collection_staff ON audit_log(action,actor_id,target_id);
ALTER TABLE daily_collection ADD COLUMN ledger_id UUID;
