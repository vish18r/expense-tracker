-- Payment and Khata pages already have matching indexes in V22.
-- Inbox pages include a stable tie-breaker and skip dismissed rows.
CREATE INDEX notification_visible_page ON notifications(user_id, created_at DESC, id DESC)
    WHERE dismissed_at IS NULL;
CREATE INDEX notification_visible_unread ON notifications(user_id)
    WHERE dismissed_at IS NULL AND read_at IS NULL;
