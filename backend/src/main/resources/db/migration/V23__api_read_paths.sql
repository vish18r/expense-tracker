-- Cursor pulls must include tombstones and break timestamp ties by id.
CREATE INDEX transaction_sync_cursor ON transactions(user_id, updated_at, id);
CREATE INDEX category_sync_cursor ON categories(user_id, updated_at, id);

-- Home reads the five most recent rows and aggregates active amounts.
CREATE INDEX transaction_home ON transactions(user_id, transaction_date DESC, created_at DESC, id)
    INCLUDE (type, amount, category_id) WHERE NOT deleted;
CREATE INDEX category_picker ON categories(user_id, upper(type), created_at) WHERE NOT deleted;
CREATE INDEX otp_email_recent ON otp_codes(upper(email), created_at DESC);

-- User administration and audit activity.
CREATE INDEX users_recent ON users(created_at DESC, id);
CREATE INDEX users_shop_members ON users(parent_admin_id, created_at DESC, id) WHERE role='GENERAL_USER';
CREATE INDEX audit_actor_recent ON audit_log(actor_id, occurred_at DESC, id);
CREATE INDEX audit_membership ON audit_log(target_id, actor_id) WHERE action='USER_CREATED';

-- Member restore includes deleted rows. Shop pages and recent edits use different sort keys.
CREATE INDEX khata_restore_page ON khata_entries(added_by, occurred_at DESC, id);
CREATE INDEX khata_shop_page ON khata_entries(owner_admin_id, occurred_at DESC, id) WHERE deleted_at IS NULL;
CREATE INDEX khata_recent_edits ON khata_entries(owner_admin_id, updated_at DESC, id);
CREATE INDEX khata_global_page ON khata_entries(occurred_at DESC, id) WHERE deleted_at IS NULL;
