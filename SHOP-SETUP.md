# Shop accounts and Khata book

## Local startup

Use a fresh password. The password previously pasted in chat should never be reused. The first login requires another change. These prompts keep the password out of PowerShell history.

```powershell
Set-Location C:\Mobile-App\backend
$env:SUPERADMIN_EMAIL = Read-Host "Super admin email"
$env:SUPERADMIN_PHONE = Read-Host "Super admin mobile"
$env:SUPERADMIN_PASSWORD = [System.Net.NetworkCredential]::new("", (Read-Host "New bootstrap password" -AsSecureString)).Password
mvn spring-boot:run
```

Set the other values in the ignored backend .env before starting. Use the intended database. Spring Boot can run schema migrations on startup. Before enabling Flyway on an existing installation check for duplicate non-null mobile numbers, multiple super admins, and orphaned accounts. Resolve conflicts explicitly. V18 adds shop columns and Khata tables, V19 changes USER to ADMIN and adds a unique singleton constraint, and V20 adds appearance and category fields. STAFF is preserved. The existing V1 baseline assumes a Hibernate-created schema. Do not point this migration chain at a completely empty Postgres database.

The seeder skips an existing super admin and refuses to promote an existing account by email or mobile. A matching existing account needs a separate reviewed migration. Do not put real values in source files. Close the shell after use.

## Render

Under the backend service, open Environment and add the following keys. Use the prod profile. Ensure the database URL is a PostgreSQL JDBC URL. Saving changes on Render may trigger a deploy.

```text
SPRING_PROFILES_ACTIVE
SUPERADMIN_EMAIL
SUPERADMIN_PHONE
SUPERADMIN_PASSWORD
JWT_SECRET
SPRING_DATASOURCE_URL
SPRING_DATASOURCE_USERNAME
SPRING_DATASOURCE_PASSWORD
SMTP_HOST
SMTP_PORT
SMTP_USERNAME
SMTP_PASSWORD
MAIL_FROM
APP_DOWNLOAD_URL
BREVO_API_KEY
APP_LOGO_URL
APP_DEEP_LINK
```

Use a strong random JWT key of at least 32 bytes. Invitations and resets need SMTP with TLS and an HTTPS download URL. OTP, reminder and deletion mail use Brevo. Configure a verified sender. The logo and reminder button are optional HTTPS URLs. Keep server variables out of Expo.

## API

All paths use the /api prefix. Use bearer authentication. Pages start at zero.

- POST /auth/register accepts shopName. GET /auth/me returns shopName, role and mustChangePassword. POST /auth/change-password and POST /auth/logout are the only authenticated actions available during a mandatory change.
- GET and POST /users list and invite accounts. GET /users/{id}/audit lists activity. POST /users/{id}/reset-password, /disable or /enable changes an account. A failed invitation returns sent=false. Resending generates a fresh password.
- GET /admin/overview and /admin/admins are super-admin only.
- GET and POST /khata list and add entries. Use clientId for retry safety. PUT and DELETE /khata/{id} require a reason. POST /khata/{id}/restore also requires a reason. GET /khata/{id}/history returns previous versions. GET /khata/summary and /khata/export.csv use q, from, to, party, item, user, min, max and deleted. Dates are inclusive YYYY-MM-DD in Asia/Kolkata. Amount limits use rupees. Stored amounts use paise.
- GET /home/summary returns availableBalance, monthIncome, monthExpense, todaySpend, safeToSpendToday, transactions and unreadCount. Pass the ETag back as If-None-Match.
- GET and PUT /me/appearance accept themeMode, updatedAt, palette and reduceAnimations. Category sync carries icon and color.

## Email previews

From backend run `mvn "-DpreviewMail=true" "-Dtest=MailPreviewTest" test`. Open the HTML files under target/mail-preview. These examples use fake data and do not send mail.

## Phone checklist

1. Sign in as the seeded super admin. Change the bootstrap password. Check counts, registrations, admins, shop members and their entries.
2. Register a new shop. Confirm ADMIN and create a general user. Verify the shop, login email and download button in the invitation. Confirm first login requires a new password.
3. As a general user check that only Khata book, Dashboard and Profile appear. Add two identical entries. Search by party, item, date and amount. Verify totals. Confirm there is no edit or delete.
4. In airplane mode add another entry. Reconnect and refresh twice. Check it appears once. Sign out, then check a different account cannot see the local entries.
5. As the owner edit with a reason, inspect history, soft-delete, include deleted entries, restore and export a filtered CSV. Check another admin cannot access these users or entries. Compare personal Home, Insights, Daily collection and Daily income before and after.
6. As super admin inspect the activity trail. Disable a member and verify their next authenticated request is refused. Re-enable and require a new login. Reset a password and verify the old token and temporary password no longer work.
7. Verify the UI in both themes. Confirm device mail delivery and the app download URL on a real phone.
