ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS palette varchar(1) default 'A';
ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS reduce_animations boolean default false;
ALTER TABLE categories ADD COLUMN IF NOT EXISTS color varchar(7);
CREATE INDEX IF NOT EXISTS home_latest ON transactions(user_id,deleted,transaction_date,created_at);
CREATE INDEX IF NOT EXISTS home_unread ON notifications(user_id,read_at);
