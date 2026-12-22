ALTER TABLE khata_entries ADD COLUMN status varchar(20) DEFAULT 'OPEN' NOT NULL CHECK(status IN ('OPEN','PARTIALLY_PAID','PAID'));
ALTER TABLE khata_entries ADD COLUMN paid_paise bigint DEFAULT 0 NOT NULL CHECK(paid_paise >= 0 AND paid_paise <= amount_paise);
ALTER TABLE khata_entries ADD COLUMN due_date date;
ALTER TABLE khata_entries ADD COLUMN settled_at timestamp with time zone;
CREATE INDEX baki_owner_status ON khata_entries(owner_admin_id,status);
CREATE TABLE khata_payments (
 id uuid PRIMARY KEY, client_id uuid NOT NULL UNIQUE, user_id uuid NOT NULL REFERENCES users(id),
 owner_admin_id uuid NOT NULL REFERENCES users(id), entry_id uuid REFERENCES khata_entries(id),
 type varchar(12) NOT NULL CHECK(type IN ('PAYMENT','WAIVER','REVERSAL')),
 amount_paise bigint NOT NULL CHECK(amount_paise>0),
 method varchar(8) NOT NULL CHECK(method IN ('CASH','UPI','CARD','BANK','OTHER')),
 note varchar(500), reason varchar(500), reverses_payment_id uuid UNIQUE REFERENCES khata_payments(id),
 paid_at timestamp with time zone NOT NULL, recorded_by uuid NOT NULL REFERENCES users(id),
 created_at timestamp with time zone NOT NULL, remaining_paise bigint NOT NULL,
 CHECK(type='PAYMENT' OR (reason IS NOT NULL AND length(trim(reason))>0)),
 CHECK((type='REVERSAL')=(reverses_payment_id IS NOT NULL))
);
CREATE INDEX baki_user_time ON khata_payments(user_id,paid_at);
CREATE INDEX baki_entry ON khata_payments(entry_id);
CREATE TABLE khata_payment_allocations (
 payment_id uuid NOT NULL REFERENCES khata_payments(id), entry_id uuid NOT NULL REFERENCES khata_entries(id),
 amount_paise bigint NOT NULL CHECK(amount_paise>0), PRIMARY KEY(payment_id,entry_id)
);
CREATE INDEX baki_alloc_entry ON khata_payment_allocations(entry_id);
CREATE TABLE khata_outbox (
 id uuid PRIMARY KEY, payment_id uuid REFERENCES khata_payments(id), user_id uuid NOT NULL REFERENCES users(id),
 channel varchar(16) NOT NULL, reminder_day date, body varchar(1000) NOT NULL,
 created_at timestamp with time zone NOT NULL, next_attempt timestamp with time zone NOT NULL,
 attempts integer DEFAULT 0 NOT NULL, sent_at timestamp with time zone,
 UNIQUE(payment_id,channel), UNIQUE(user_id,reminder_day,channel)
);
CREATE INDEX baki_outbox_due ON khata_outbox(sent_at,next_attempt);