# Deploy Notes

## Accounts/wallets feature removal (2026-12-03)

The Accounts/wallets feature (controller, service, repository, entities, DTOs, and the
mobile Accounts screen/drawer item) was removed from the codebase. Per explicit instruction,
**the database was left untouched**:

- The `accounts` and `transfers` tables still exist in production, with all their data intact.
  No migration drops them.
- `transactions.account_id` still exists in production (it was already a nullable column) and
  still holds whatever values were written while the feature was live. The code no longer reads
  or writes it.

**Pending decision — do not act on this without separate approval:** if the `accounts` and
`transfers` tables, and the `transactions.account_id` column, should eventually be dropped for
real, that needs its own explicit migration and explicit approval at that time. Nothing here
authorizes that.
