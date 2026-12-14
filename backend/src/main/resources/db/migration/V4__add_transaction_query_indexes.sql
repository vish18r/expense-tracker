-- Composite indexes for the dashboard / insights / grouped-transactions queries. Every one of
-- them starts with user_id (all reads are per-user) and then the column it filters or groups by.
--   (user_id, transaction_date)           -- already exists in production as
--                                            idx_transactions_user_date; IF NOT EXISTS makes this a no-op there
--   (user_id, category_id)                -- per-category sums and category filters
--   (user_id, type, transaction_date)     -- income/expense sums and series over a date range
--
-- NOT built with CREATE INDEX CONCURRENTLY on purpose: under Flyway that statement waits forever
-- for Flyway's own metadata connection, which stays idle inside a transaction, so the deploy hung
-- at this migration. A plain CREATE INDEX briefly blocks writes to `transactions` while it builds,
-- which is fine for a table of this size.

-- A previous (hung and then interrupted) CONCURRENTLY attempt can leave an INVALID index behind;
-- IF NOT EXISTS would then skip it forever, so drop only invalid leftovers first.
DO $$
DECLARE
    r record;
BEGIN
    FOR r IN
        SELECT c.relname
        FROM pg_index i
        JOIN pg_class c ON c.oid = i.indexrelid
        WHERE c.relname IN ('idx_transactions_user_date',
                            'idx_transactions_user_category',
                            'idx_transactions_user_type_date')
          AND NOT i.indisvalid
    LOOP
        EXECUTE format('DROP INDEX IF EXISTS %I', r.relname);
    END LOOP;
END $$;

CREATE INDEX IF NOT EXISTS idx_transactions_user_date
    ON transactions (user_id, transaction_date);
CREATE INDEX IF NOT EXISTS idx_transactions_user_category
    ON transactions (user_id, category_id);
CREATE INDEX IF NOT EXISTS idx_transactions_user_type_date
    ON transactions (user_id, type, transaction_date);
