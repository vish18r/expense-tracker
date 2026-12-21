ALTER TABLE users ADD COLUMN IF NOT EXISTS parent_admin_id uuid;
ALTER TABLE users ADD COLUMN IF NOT EXISTS created_by uuid;
ALTER TABLE users ADD COLUMN IF NOT EXISTS shop_name varchar(255);
ALTER TABLE users ADD COLUMN IF NOT EXISTS temp_password_expires_at timestamp with time zone;
ALTER TABLE users ADD COLUMN IF NOT EXISTS disabled_at timestamp with time zone;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at timestamp with time zone;
ALTER TABLE users ADD COLUMN IF NOT EXISTS session_version integer not null default 0;
ALTER TABLE users ALTER COLUMN role SET DEFAULT 'ADMIN';
CREATE INDEX users_parent_idx ON users(parent_admin_id);
CREATE UNIQUE INDEX users_mobile_unique ON users(phone_number);
CREATE TABLE khata_entries (
 id uuid primary key, client_id uuid not null, owner_admin_id uuid not null,
 added_by uuid not null, party_name varchar(120) not null, item_name varchar(120) not null,
 amount_paise bigint not null check(amount_paise>0), note varchar(500),
 occurred_at timestamp with time zone not null, created_at timestamp with time zone not null,
 updated_at timestamp with time zone not null, deleted_at timestamp with time zone,
 deleted_reason varchar(250), revision integer not null, UNIQUE(added_by,client_id));
CREATE INDEX khata_shop_time ON khata_entries(owner_admin_id,occurred_at);
CREATE INDEX khata_user_time ON khata_entries(added_by,occurred_at);
CREATE INDEX khata_party ON khata_entries(party_name);
CREATE TABLE khata_entry_revisions (
 id uuid primary key, client_id uuid not null, owner_admin_id uuid not null,
 added_by uuid not null, party_name varchar(120) not null, item_name varchar(120) not null,
 amount_paise bigint not null check(amount_paise>0), note varchar(500),
 occurred_at timestamp with time zone not null, created_at timestamp with time zone not null,
 updated_at timestamp with time zone not null, deleted_at timestamp with time zone,
 deleted_reason varchar(250), revision integer not null, entry_id uuid not null, actor_id uuid not null, action varchar(20) not null,
 reason varchar(250) not null, changed_at timestamp with time zone not null, unique(entry_id,revision));
