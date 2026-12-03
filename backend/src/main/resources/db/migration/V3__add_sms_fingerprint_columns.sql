-- Adds the columns TransactionEntity has required since the SMS-import-dedup feature was
-- written, which were never actually created in production: that feature and the switch to
-- ddl-auto=validate landed in the same deploy, so Hibernate's old ddl-auto=update never got a
-- chance to add them, and validate then fails hard on startup ("missing column
-- [sms_fingerprint] in table [transactions]"). All three are nullable with no default, so this
-- is a safe, fast, metadata-only ALTER TABLE even on a populated table (no table rewrite).
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS sms_fingerprint TEXT;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS sms_received_at TIMESTAMP;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS sms_sender TEXT;

-- Matches TransactionEntity's @UniqueConstraint(columnNames = {"userId", "smsFingerprint"}).
-- Standard SQL unique constraints treat NULL as distinct from any other value, so the many
-- existing rows with a null sms_fingerprint (manual entries) don't collide with each other.
ALTER TABLE transactions ADD CONSTRAINT uk_transactions_user_sms_fingerprint
    UNIQUE (user_id, sms_fingerprint);
