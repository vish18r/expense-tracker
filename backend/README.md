# Expense Tracker Backend

Spring Boot 3.3.5 backend for the Expense Tracker app: email OTP auth, per-user transactions
and categories, offline sync and backup, live updates over WebSocket, push notifications,
and shared groups with roles.

## Requirements

- Java 21+ (built and tested with Java 24; `pom.xml` targets language level 21)
- Maven 3.9+
- Docker + Docker Compose (optional, for the containerized PostgreSQL setup)

## Environment variables

Copy `.env.example` to `.env` (or export the variables directly in your shell) and fill in real values.
No secrets are hard-coded — everything below has a safe local-dev default except where noted.

| Variable | Purpose | Local default |
|---|---|---|
| `DB_URL` | JDBC URL for PostgreSQL | unset → uses file-based H2 at `./data/expense-tracker` |
| `DB_DRIVER` | JDBC driver class | `org.h2.Driver` |
| `DB_USERNAME` | DB username | `sa` |
| `DB_PASSWORD` | DB password | empty |
| `DB_NAME` | Postgres database name (docker-compose only) | `expense_tracker` |
| `MAIL_HOST` | SMTP host | unset → OTP codes are printed to the console instead of emailed |
| `MAIL_PORT` | SMTP port | `587` |
| `MAIL_USERNAME` | SMTP username | unset |
| `MAIL_PASSWORD` | SMTP password | unset |
| `MAIL_FROM` | "From" address for OTP emails | `no-reply@expensetracker.local` |
| `JWT_SECRET` | Secret used to sign JWTs | unset → a random secret is generated at startup (tokens won't survive a restart) |
| `JWT_EXPIRATION_MINUTES` | JWT lifetime in minutes | `525600` (365 days) |
| `FCM_SERVER_KEY` | Firebase Cloud Messaging legacy server key | unset → push notifications are skipped entirely |

On PowerShell, set variables for the current session like this:

```powershell
$env:MAIL_HOST = "smtp.example.com"
$env:MAIL_USERNAME = "your-smtp-username"
$env:MAIL_PASSWORD = "your-smtp-password"
$env:JWT_SECRET = "a-long-random-secret"
```

If you don't set `MAIL_HOST`, the server will log each OTP code to the console instead of
sending an email, which is convenient for local development. Likewise, if `FCM_SERVER_KEY`
is unset, push notifications are silently skipped rather than failing requests.

### Setting up Gmail SMTP (for real OTP emails)

1. Go to your Google Account → **Security** → **2-Step Verification** (must be turned on).
2. Scroll to **App passwords**, create one for "Mail", and copy the 16-character password.
3. Set the variables for your current PowerShell session:
   ```powershell
   $env:MAIL_HOST = "smtp.gmail.com"
   $env:MAIL_PORT = "587"
   $env:MAIL_USERNAME = "your-gmail-address@gmail.com"
   $env:MAIL_PASSWORD = "the-16-character-app-password"
   $env:MAIL_FROM = "your-gmail-address@gmail.com"
   ```
   Never use your normal Gmail account password here — only an App Password.

To use PostgreSQL instead of the default H2 file database locally, set `DB_URL`, `DB_DRIVER`
(to `org.postgresql.Driver`), `DB_USERNAME`, and `DB_PASSWORD`. In production, activate the
`prod` Spring profile instead (see below), which requires PostgreSQL and has no H2 fallback.

## Running locally

```powershell
cd backend
mvn spring-boot:run
```

The server starts on `http://localhost:8080`, using the H2 file database by default.

## Running with Docker (PostgreSQL)

```powershell
cd backend
$env:DB_PASSWORD = "a-strong-password"
$env:JWT_SECRET = "a-long-random-secret"
docker compose up --build
```

This builds the app image, starts PostgreSQL, and runs the app with `SPRING_PROFILES_ACTIVE=prod`
against it. See `.env.example` for all variables `docker-compose.yml` reads.

## API

All endpoints below except `request-otp` and `verify-otp` require `Authorization: Bearer <token>`.

### Auth

- `POST /api/auth/request-otp` — `{ "email": "..." }`. Generates and emails a 6-digit code
  (prints to console if mail isn't configured). Always returns the same success message
  regardless of whether the email exists. Limited to 3 requests per email per 10 minutes.
- `POST /api/auth/verify-otp` — `{ "email": "...", "code": "123456" }`. Returns `{ "token": "..." }`
  on success. A code expires after 5 minutes, allows 5 wrong attempts before being locked out,
  and can only be used once. Also rate-limited to 10 verify calls per email per 10 minutes,
  independent of the per-code attempt limit. All failure cases return a generic 401 message.
- `GET /api/auth/me` — returns the caller's `id`, `email`, `createdAt`, `verified`.

### Password-based auth (used by the mobile app's Login/Signup/Verify/Forgot screens)

- `POST /api/auth/register` — `{ "firstName", "lastName", "email", "mobile", "password" }`.
  Creates an unverified account (password hashed with BCrypt) and emails a 6-digit code.
  409 if the email already has an account; 429 if rate-limited (3 per email per 10 minutes).
- `POST /api/auth/verify-email` — `{ "email", "code" }`. Marks the account verified and
  returns `{ "token": "..." }`. Same expiry/attempt/rate-limit rules as `verify-otp` above.
- `POST /api/auth/login` — `{ "identifier", "password" }` (identifier is email or mobile).
  Returns `{ "token": "..." }` on success. 401 with "Please verify your email before logging
  in" for an unverified account; 401 with a generic invalid-credentials message otherwise;
  429 if rate-limited (10 attempts per identifier per 10 minutes).
- `POST /api/auth/forgot-password` — `{ "identifier" }`. Always returns the same generic
  message regardless of whether the account exists; emails a reset code when it does.
  Rate-limited to 3 requests per identifier per 10 minutes.

### Categories and transactions

All scoped to the authenticated user; list endpoints support `?page=0&size=20`.

- `GET/POST /api/categories`, `GET/PUT/DELETE /api/categories/{id}` — `{ "name": "...", "type": "income"|"expense" }`
- `GET/POST /api/transactions`, `GET/PUT/DELETE /api/transactions/{id}` —
  `{ "categoryId": "...", "type": "income"|"expense", "amount": 12.34, "note": "...", "transactionDate": "YYYY-MM-DD" }`
- `GET /api/summary?month=YYYY-MM` — `{ "income", "expense", "total", "byCategory": { categoryId: amount } }`

### Sync and backup

- `POST /api/sync/push` — `{ "categories": [...], "transactions": [...] }`, each item carrying
  `id` (null for a new record), its fields, `deleted`, and `updatedAt`. The record with the
  latest `updatedAt` wins on conflict; stale pushes are silently skipped. Returns
  `{ "applied": n, "skippedDueToConflict": n }`.
- `GET /api/sync/pull?since=<ISO-8601 instant>` — returns categories/transactions (including
  soft-deleted ones, marked `deleted: true`) changed after that time, plus `serverTime` to use
  as the next `since` value.
- `GET /api/backup` — exports all of the caller's current (non-deleted) categories and
  transactions as JSON.

### Live updates and push

- `GET /ws` (SockJS/STOMP) — connect with `?token=<JWT>`; subscribe to `/user/queue/updates`
  to receive a `{ entityType, action, id, occurredAt }` event whenever one of your
  transactions or categories changes.
- `POST /api/devices/register` — `{ "token": "<FCM device token>" }`. Registers a device to
  receive push notifications (sent automatically when you create a transaction; skipped if
  `FCM_SERVER_KEY` is unset).

### Shared groups

- `POST /api/groups` — `{ "name": "..." }`. Creates a group; you become its `OWNER`.
- `GET /api/groups/{id}` / `GET /api/groups/{id}/members` — any member can read.
- `POST /api/groups/{id}/invite` — owner-only. `{ "email": "...", "role": "OWNER"|"EDITOR"|"VIEWER" }`.
  The invited email must already have an account.
- `PUT /api/groups/{id}/members/{memberId}` — owner-only. `{ "role": "..." }`.
- `DELETE /api/groups/{id}/members/{memberId}` — owner-only.
- Every group endpoint checks membership (404 for non-members) and, for mutations, ownership
  (403 for non-owners).

## Testing the endpoints manually

With the server running on `http://localhost:8080`:

**PowerShell:**

```powershell
Invoke-RestMethod -Uri http://localhost:8080/api/auth/request-otp -Method Post `
  -ContentType "application/json" -Body (@{ email = "test@example.com" } | ConvertTo-Json)

# Check the server console for the printed OTP code if MAIL_HOST is unset, then:
$verify = Invoke-RestMethod -Uri http://localhost:8080/api/auth/verify-otp -Method Post `
  -ContentType "application/json" -Body (@{ email = "test@example.com"; code = "123456" } | ConvertTo-Json)
$token = $verify.token

Invoke-RestMethod -Uri http://localhost:8080/api/auth/me -Headers @{ Authorization = "Bearer $token" }

$cat = Invoke-RestMethod -Uri http://localhost:8080/api/categories -Method Post `
  -Headers @{ Authorization = "Bearer $token" } -ContentType "application/json" `
  -Body (@{ name = "Groceries"; type = "expense" } | ConvertTo-Json)

Invoke-RestMethod -Uri http://localhost:8080/api/transactions -Method Post `
  -Headers @{ Authorization = "Bearer $token" } -ContentType "application/json" `
  -Body (@{ categoryId = $cat.id; type = "expense"; amount = 45.50; note = "Weekly shop"; transactionDate = "2026-11-20" } | ConvertTo-Json)

Invoke-RestMethod -Uri "http://localhost:8080/api/summary?month=2026-11" -Headers @{ Authorization = "Bearer $token" }
Invoke-RestMethod -Uri "http://localhost:8080/api/backup" -Headers @{ Authorization = "Bearer $token" }
```

**curl:**

```bash
curl -X POST http://localhost:8080/api/auth/request-otp \
  -H "Content-Type: application/json" -d '{"email":"test@example.com"}'

curl -X POST http://localhost:8080/api/auth/verify-otp \
  -H "Content-Type: application/json" -d '{"email":"test@example.com","code":"123456"}'

curl http://localhost:8080/api/auth/me -H "Authorization: Bearer <token>"

curl -X POST http://localhost:8080/api/categories -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" -d '{"name":"Groceries","type":"expense"}'

curl "http://localhost:8080/api/summary?month=2026-11" -H "Authorization: Bearer <token>"
curl "http://localhost:8080/api/backup" -H "Authorization: Bearer <token>"
```

## Running tests

```powershell
mvn test
```

Covers: the OTP flow (correct/wrong/expired/reused codes, request and verify rate limiting),
per-user data scoping on categories and transactions (one user cannot read another's data),
sync push conflict resolution (stale vs. fresh `updatedAt`), backup export, and group
permissions (owner-only invite/role-change/removal, membership-gated reads).

## H2 console

While running locally with the default H2 database, the H2 web console is available at
`http://localhost:8080/h2-console` (JDBC URL: `jdbc:h2:file:./data/expense-tracker`).
