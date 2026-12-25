CREATE TABLE IF NOT EXISTS personal_friends (
 id UUID PRIMARY KEY,
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 name VARCHAR(120) NOT NULL CHECK (length(trim(name))>0),
 phone_number VARCHAR(24), email VARCHAR(254), notes VARCHAR(1000),
 is_active BOOLEAN NOT NULL DEFAULT TRUE,
 reminders BOOLEAN NOT NULL DEFAULT FALSE,
 created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(user_id,id)
);
CREATE INDEX IF NOT EXISTS personal_friend_name ON personal_friends(user_id,name,id);
CREATE INDEX IF NOT EXISTS personal_friend_phone ON personal_friends(user_id,phone_number);
CREATE TABLE IF NOT EXISTS personal_transactions (
 id UUID PRIMARY KEY,
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 friend_id UUID NOT NULL,
 client_id UUID NOT NULL,
 sequence_no BIGINT GENERATED ALWAYS AS IDENTITY,
 transaction_type VARCHAR(16) NOT NULL CHECK(transaction_type IN ('MONEY_GIVEN','MONEY_RECEIVED')),
 amount NUMERIC(16,2) NOT NULL CHECK(amount>0),
 transaction_date DATE NOT NULL,
 payment_method VARCHAR(16) NOT NULL CHECK(payment_method IN ('CASH','UPI','BANK_TRANSFER','OTHER')),
 expected_repayment_date DATE, notes VARCHAR(1000), reference_number VARCHAR(120),
 created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
 deleted_at TIMESTAMP WITH TIME ZONE,
 CHECK(expected_repayment_date IS NULL OR (transaction_type='MONEY_GIVEN' AND expected_repayment_date>=transaction_date)),
 FOREIGN KEY(user_id,friend_id) REFERENCES personal_friends(user_id,id) ON DELETE CASCADE,
 UNIQUE(user_id,client_id)
);
CREATE INDEX IF NOT EXISTS personal_history ON personal_transactions(user_id,friend_id,transaction_date,sequence_no);
CREATE INDEX IF NOT EXISTS personal_recent ON personal_transactions(user_id,transaction_date,sequence_no);
CREATE INDEX IF NOT EXISTS personal_type_date ON personal_transactions(user_id,transaction_type,transaction_date);
