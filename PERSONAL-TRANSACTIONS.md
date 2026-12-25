# Personal Transactions

Access the module from the drawer between Dashboard and Categories. USER, ADMIN and SUPER_ADMIN see only their own data. GENERAL_USER stays in Khata and STAFF keeps its existing restricted menu. Personal lending is independent of Khata.

## Data and accounting

Flyway V26 adds personal_friends and personal_transactions. Existing rows and tables are unchanged. The composite foreign key (user_id, friend_id) prevents cross-owner associations. The amount is NUMERIC(16,2) with a positive-value constraint. Indexes support owner, contact, date, type and chronological friend history lookups. The H2 development and test startup reuses the same migration. Production Flyway has not been run.

The service locks a single friend for writes. It evaluates the minimum running balance across the complete edited timeline and rolls back negative histories. It orders by transaction date then generated sequence. An edit keeps the original sequence. For FIFO, each loan's unpaid principal is the smaller of that loan amount and the positive difference between cumulative lending through that loan and all repayments. An open loan is overdue starting the day after its due date in Asia/Kolkata.

The summary includes archived friends and their money. Archiving prevents ledger writes until restoration. Zero outstanding counts as settled, including a new friend with no loans. Pending includes partial payments. A new loan after settlement uses lifetime amounts for the partial-payment label. A deleted transfer is excluded from balances and history but its record and submission key remain reserved.

Available cash equals all-time ordinary income less ordinary expenses less personal outstanding. The Home summary, dashboard overview and profile stats use this balance. Monthly income, expense, savings and Khata data do not include lending records. Mobile applies the server's outstanding value once to the existing local cash balance in paise to preserve unsynced ordinary transactions. If a summary has never loaded in the session the unadjusted balance is labelled accordingly. Previously loaded values can be stale offline. Pull to refresh when connected. The lending ledger requires a network connection.

## HTTP contract

All paths below start with `/api/personal-transactions`. Supply the standard Bearer authentication header. Responses use the app's direct JSON convention. No owner ID is accepted as authority.

| Method | Path | Result |
|---|---|---|
| GET | /summary | Lifetime totals and counts |
| POST | /friends | Create and return ID |
| GET | /friends | Paged friend summaries |
| GET | /friends/{id} | Contact, status, dates, totals and repayment percentage |
| PUT | /friends/{id} | Replace contact and reminder preferences |
| DELETE | /friends/{id} | Archive |
| POST | /friends/{id}/restore | Restore |
| POST | /preview | Prospective balance and maximum repayment before historical validation |
| POST | /transactions | Create transfer or replay the same submission |
| GET | /transactions | Paged cross-friend history |
| GET | /friends/{id}/transactions | Paged friend history |
| GET | /transactions/{id} | Transfer with running balance and FIFO result |
| PUT | /transactions/{id} | Replace transfer on the same friend |
| DELETE | /transactions/{id} | Soft delete after historical validation |
| GET | /reports | Filtered monthly totals across all matching pages |
| GET | /export | Filtered UTF-8 CSV with formula-sensitive fields escaped |

List results have `items`, `page` and `hasNext`. Use zero-based page, size 1–100 (default 25), q for a name or phone substring, active=true or false, status=PENDING, PARTIALLY_PAID or SETTLED, overdue=true, and sort=latest, balance or name. Transaction lists, monthly reports and CSV also accept friendId, type, method, inclusive start and end ISO dates, and settled=true for fully repaid individual loans. A friend's SETTLED status and a fully repaid individual loan are different filters. The default sort shows newest first. Running balances always include earlier transactions, even when filtered out.

### Create a friend

POST /friends

```json
{"name":"Friend A","phoneNumber":null,"email":null,"notes":"Sample","reminders":true}
```

Example response

```json
{"id":"12345678-1234-4123-8123-123456789001"}
```

### Record lending or repayment

POST /transactions. Generate a new clientId UUID per new submission and reuse it on retries. A repeat with an identical payload returns the original id. A conflicting key returns 409. Use CASH, UPI, BANK_TRANSFER or OTHER. Amounts can be supplied as decimal strings.

```json
{"clientId":"12345678-1234-4123-8123-123456789002","friendId":"12345678-1234-4123-8123-123456789001","transactionType":"MONEY_GIVEN","amount":"10000.00","transactionDate":"2026-12-20","expectedRepaymentDate":"2027-01-20","paymentMethod":"UPI","notes":"Sample","referenceNumber":null}
```

```json
{"clientId":"12345678-1234-4123-8123-123456789003","friendId":"12345678-1234-4123-8123-123456789001","transactionType":"MONEY_RECEIVED","amount":"2000.00","transactionDate":"2026-12-23","paymentMethod":"CASH"}
```

Each successful write returns a JSON object containing id. For POST /preview send friendId, transactionType and amount, plus id when editing. Only the final save checks all historical dates.

### Summary after the two-friend example

```json
{"totalMoneyGiven":17000,"totalMoneyReceived":3000,"outstandingBalance":14000,"totalFriends":2,"pendingFriends":2,"partiallyPaidFriends":2,"settledFriends":0,"overdueFriends":0,"totalTransactions":5,"currency":"INR"}
```

This example assumes no expired dates. Invalid fields return 400, expired credentials 401, restricted roles 403, missing or foreign records 404, and inconsistent balances or conflicting submissions 409. The owner-only inbox reminder runs at 09:00 IST and deduplicates by friend and due date. No friend receives mail, SMS or push messages.

## Test results

| Check | Result |
|---|---|
| Backend, offline Maven with `-DpersonalHttp=true` | 209 passed, 0 failures, 0 errors, 0 skipped |
| Personal integration suite including mobile-to-HTTP | 6 passed, included in the backend count |
| Mobile `npm test` | 186 passed |
| Mobile `npx tsc --noEmit` | Passed |
| Mobile `npx expo export --platform android` | Passed, `mobile/dist/personal-3dadf81d` |
| `git diff --check` | Passed |

To repeat the HTTP check, install the project's mobile dependencies and run `mvn "-DpersonalHttp=true" "-Dtest=PersonalIntegrationTest" test` in backend. The harness launches the TypeScript mobile client in Node, substituting an in-memory session for device storage, and connects to a loopback-only Spring Boot server. The normal suite leaves this optional Node-dependent test off. No native build or production changes were made.

## Verification checklist

- [x] Friend creation, updates, search, archive, restore and owner isolation
- [x] Multiple loans, partial and full repayments, subsequent lending, FIFO and overdue status
- [x] Idempotent retry, conflicting history rollback, concurrent repayments and decimal amounts
- [x] Home, Dashboard and Profile accounting, filtering, pagination, monthly reports and CSV
- [x] Owner-only opt-in reminder delivery and duplicate suppression
- [x] Local mobile API client against real Spring HTTP and an H2 test database
- [x] Light and dark component previews with sample fixtures
- [ ] Native Android and iOS interaction, keyboard, date picker, sharing and assistive technology
- [ ] PostgreSQL migration, production-volume query plans and live network latency

### Phone verification

Open Personal Transactions, add two friends, give 10,000 and 2,000 to A and 5,000 to B, then receive 2,000 from A and 1,000 from B. Check 14,000 outstanding, two pending and no changes to ordinary income or expenses. Open A, test full repayment, new lending, editing and deletion. Try an overpayment and an earlier date. Check filters, archive/restore, CSV sharing, offline errors, light/dark mode, larger text and account switching.

### Preview images

The following are React Native Web screenshots with synthetic fixtures, mocked native dependencies and static list rendering. They do not show live accounts. Run `node scripts/personal-preview.cjs` from mobile to generate the local HTML for both palettes.

[Overview](personal-screens/overview-dark.png) · [Friend](personal-screens/details-light.png) · [History](personal-screens/history-dark.png) · [Add friend](personal-screens/friend-light.png) · [Give](personal-screens/give-light.png) · [Receive](personal-screens/receive-dark.png)

## Changed files

- Modified `backend/src/main/java/com/expensetracker/BakiDatabase.java`
- Modified `backend/src/main/java/com/expensetracker/HomeSummary.java`
- Modified `backend/src/main/java/com/expensetracker/api/rest/notification/dto/NotificationResponse.java`
- Modified `backend/src/main/java/com/expensetracker/core/service/dashboard/DashboardService.java`
- Modified `backend/src/main/java/com/expensetracker/core/service/notification/NotificationService.java`
- Modified `backend/src/main/java/com/expensetracker/core/service/profile/ProfileService.java`
- Modified `mobile/src/api/notifications.ts`
- Modified `mobile/src/app/(tabs)/dashboard.tsx`
- Modified `mobile/src/app/(tabs)/home.tsx`
- Modified `mobile/src/app/(tabs)/profile.tsx`
- Modified `mobile/src/app/_layout.tsx`
- Modified `mobile/src/components/SideMenu.tsx`
- Modified `mobile/src/components/home/BalanceCard.tsx`
- Modified `mobile/src/menuItems.test.ts`
- Modified `mobile/src/menuItems.ts`
- Modified `mobile/src/noticeModel.ts`
- Modified `mobile/src/ui/galleryCases.ts`
- Created `backend/src/main/java/com/expensetracker/PersonalController.java`
- Created `backend/src/main/java/com/expensetracker/PersonalLedger.java`
- Created `backend/src/main/java/com/expensetracker/PersonalReminders.java`
- Created `backend/src/main/resources/db/migration/V26__personal_transactions.sql`
- Created `backend/src/test/java/com/expensetracker/admin/PersonalIntegrationTest.java`
- Created `mobile/scripts/personal-http.cjs`
- Created `mobile/scripts/personal-preview.cjs`
- Created `mobile/src/api/personal.ts`
- Created `mobile/src/app/personal-transactions.tsx`
- Created `mobile/src/components/PersonalCards.tsx`
- Created `mobile/src/components/PersonalForm.tsx`
- Created `mobile/src/personal.test.ts`
- Created `mobile/src/personal.ts`
- Created `personal-screens/details-light.png`
- Created `personal-screens/friend-light.png`
- Created `personal-screens/give-light.png`
- Created `personal-screens/history-dark.png`
- Created `personal-screens/overview-dark.png`
- Created `personal-screens/receive-dark.png`
- Created `PERSONAL-TRANSACTIONS.md`
