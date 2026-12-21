ALTER TABLE daily_collection ADD COLUMN edited_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE daily_collection ADD COLUMN voided_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE daily_collection ADD COLUMN voided_by UUID;
ALTER TABLE daily_collection ADD COLUMN void_reason VARCHAR(200);
ALTER TABLE users ADD COLUMN share_shop_total BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE closing_cash (
  id UUID PRIMARY KEY, shop_id UUID NOT NULL, day_key DATE NOT NULL,
  amount_paise BIGINT NOT NULL, UNIQUE(shop_id,day_key)
);
CREATE INDEX idx_daily_author_time ON daily_collection(added_by,occurred_at);
CREATE INDEX idx_daily_channel_time ON daily_collection(source,occurred_at);
CREATE INDEX idx_daily_audit_entry ON audit_log(target_id,occurred_at);
