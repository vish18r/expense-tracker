-- flyway:executeInTransaction=false

-- Composite indexes for the dashboard / insights / grouped-transactions queries. Every one of
-- them starts with user_id (all reads are per-user) and then the column it filters or groups by.
-- CONCURRENTLY builds each index without locking writes, so the app stays available on the
-- live table (same reason V2 drops its indexes concurrently).
--   (user_id, transaction_date)           -- already exists in production as
--                                            idx_transactions_user_date; IF NOT EXISTS makes this a no-op there
--   (user_id, category_id)                -- per-category sums and category filters
--   (user_id, type, transaction_date)     -- income/expense sums and series over a date range
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_transactions_user_date
    ON transactions (user_id, transaction_date);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_transactions_user_category
    ON transactions (user_id, category_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_transactions_user_type_date
    ON transactions (user_id, type, transaction_date);
