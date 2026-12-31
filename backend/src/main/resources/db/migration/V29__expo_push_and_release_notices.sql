-- Expo push tokens registered by the mobile app (one row per device token; a token is reassigned
-- to the current user if the device changes hands).
CREATE TABLE IF NOT EXISTS expo_push_tokens (
    id         UUID                     NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id    UUID                     NOT NULL,
    token      VARCHAR(255)             NOT NULL UNIQUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- App versions that have already had their release notice (in-app + push) sent. The version is
-- unique so a release is announced at most once.
CREATE TABLE IF NOT EXISTS app_release_notices (
    id         UUID                     NOT NULL PRIMARY KEY,
    version    VARCHAR(64)              NOT NULL UNIQUE,
    title      VARCHAR(200)             NOT NULL,
    body       VARCHAR(500)             NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
