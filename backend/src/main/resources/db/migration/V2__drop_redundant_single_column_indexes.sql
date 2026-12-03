-- flyway:executeInTransaction=false

-- Drop two single-column indexes that are redundant: both tables already carry a composite
-- index whose leading column is user_id (idx_transactions_user_date /
-- idx_categories_user_updated_at), which Postgres can use just as well for a user_id-only
-- filter. Keeping the single-column duplicates only adds write overhead with no read benefit.
-- CONCURRENTLY avoids locking the tables during the drop, so the app stays available.
DROP INDEX CONCURRENTLY IF EXISTS idx_transactions_user_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_categories_user_id;
