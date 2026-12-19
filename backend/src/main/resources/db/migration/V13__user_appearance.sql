-- Theme choice (LIGHT, DARK or SYSTEM) saved per user, so it comes back after a reinstall.
ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS theme_mode VARCHAR(10);
ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS theme_updated_at TIMESTAMP WITH TIME ZONE;
