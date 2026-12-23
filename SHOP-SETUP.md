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

The seeder skips an existing super admin and refuses to promote an existing account by email or mobile. For a registered owner, use the existing account promotion instructions below. Do not put real values in source files. Close the shell after use.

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

Use a strong random JWT key of at least 32 bytes. Invitations and password resets use the same Brevo connection as OTP when BREVO_API_KEY is configured. Set MAIL_FROM to a verified sender. When no Brevo key is set, configure SMTP_HOST, SMTP_PORT, SMTP_USERNAME, SMTP_PASSWORD and MAIL_FROM for TLS delivery. APP_DOWNLOAD_URL is optional for invitations and resets. Only HTTPS download links are included. OTP, reminder and deletion mail use Brevo. Configure a verified sender. The logo and reminder button are optional HTTPS URLs. Keep server variables out of Expo.

## API

All paths use the /api prefix. Use bearer authentication. Pages start at zero.

- POST /auth/register accepts shopName. GET /auth/me returns shopName, role and mustChangePassword. POST /auth/change-password and POST /auth/logout are the only authenticated actions available during a mandatory change.
- GET and POST /users list and invite accounts. GET /users/{id}/audit lists activity. POST /users/{id}/reset-password, /disable or /enable changes an account. A failed invitation keeps the new account and returns sent=false. NOT_CONFIGURED means the backend needs mail settings. DELIVERY_FAILED means the send attempt failed. After fixing delivery, use Resend on the existing account. Failed resets preserve the previous password and sessions.
- GET /admin/overview and /admin/admins are super-admin only.
- GET and POST /khata list and add entries. Use clientId for retry safety. PUT and DELETE /khata/{id} require a reason. POST /khata/{id}/restore also requires a reason. GET /khata/{id}/history returns previous versions. GET /khata/summary and /khata/export.csv use q, from, to, party, item, user, min, max and deleted. Dates are inclusive YYYY-MM-DD in Asia/Kolkata. Amount limits use rupees. Stored amounts use paise.
- GET /home/summary returns availableBalance, monthIncome, monthExpense, todaySpend, safeToSpendToday, transactions and unreadCount. Pass the ETag back as If-None-Match.
- GET and PUT /me/appearance accept themeMode, updatedAt, palette and reduceAnimations. Category sync carries icon and color.

## Email previews

From backend run `mvn "-DpreviewMail=true" "-Dtest=MailPreviewTest" test`. Open the HTML files under target/mail-preview. These examples use fake data and do not send mail.

## Phone checklist

1. Sign in as the seeded super admin. Change the bootstrap password. Check counts, registrations, admins, shop members and their entries.
2. Register a new shop. Confirm ADMIN and create a general user. Verify the shop, login email and download button in the invitation. Confirm first login requires a new password.
3. As a general user verify Khata book is the only screen. Check the avatar menu, sticky day headers, totals, search and date filter. Try opening Home and Scan links. No edit or delete action should appear.
4. In airplane mode add a baki. Reconnect, refresh and check it appears once. Log out, then sign back in and verify the entries return.
5. As the owner edit with a reason, inspect history, soft-delete, include deleted entries, restore and export a filtered CSV. Check another admin cannot access these users or entries. Compare personal Home, Insights, Daily collection and Daily income before and after.
6. As super admin inspect the activity trail. Disable a member and verify their next authenticated request is refused. Re-enable and require a new login. Reset a password and verify the old token and temporary password no longer work.
7. Verify the UI in both themes. Confirm device mail delivery and the app download URL on a real phone.

## General User navigation audit

Before this change, login selected Khata directly. Its shared header opened the drawer. The tab stack was protected after the role loaded, but the root still mounted SideMenuHost, handled add-entry notification taps and registered public and viewed-user routes. The member form lacked a history list.

After authentication and any required first password change, the only member route is /khata. Profile, Change password and Log out are actions on its avatar. The restricted stack excludes the following routes.

- Startup and sign-in routes include /, /onboarding, /login, /signup, /verify, /forgot, /set-password and /restore.
- Personal routes include /(tabs), /home, /dashboard, /profile, /settings, /delete-account, /permissions, /notifications, /ai-chat, /design-preview, /budget-planner and /savings-goals.
- Entry and capture routes include /add, /success, /scan-receipt, /import-notifications, /import-sms, /transactions, /transaction-details, /capture-health, /capture-debug, /categories and /search.
- Shop and management routes include /shop-dashboard, /shop-profile, /daily-collection, /daily-collection-all, /daily-income, /users, /users/[id], /admins/[id], /admin, /admin-users, /admin-ledger, /admin-daily, /admin-income, /admin-summary and /admin-audit.

The member screen excludes SideMenuHost, HamburgerButton, TabBar, AiFab, the personal floating add button, voice and scan actions, Insights, RenamePayeeHost, PermissionsHost and personal sync triggers. The security lock remains available. Khata has its own refresh and add-only outbox. If saves are still pending, sync before logout. Logout clears this member's local Khata and session data while preserving other accounts and device preferences.

## Baki payments

The original Khata implementation uses khata_entries and khata_entry_revisions, with screens in app/khata.tsx, components/MemberBook.tsx and components/ViewedDashboard.tsx. The drawer is built by menuItems.ts. V21 adds the paid balance, due date, status and settlement timestamp, plus khata_payments, khata_payment_allocations and khata_outbox. Payment records and allocations are insert-only in the application.

All payment amounts on the API are integer paise. The mobile form accepts rupees up to two decimal places. A waiver counts toward settlement but stays separate from received cash. Reversals undo the original allocations. Remaining amounts include all active entries. Days use Asia/Kolkata. A date-only payment uses midnight in that time zone. Leave the date blank to record the current instant.

- POST /api/khata/payments accepts userId, clientId, amountPaise, method, optional entryId, paidAt and note. Use type WAIVER with a reason for a waiver. Retain clientId across retries.
- POST /api/khata/payments/{id}/reverse accepts clientId and reason. POST /api/khata/reminders/{userId} queues one reminder per Kolkata day.
- GET /api/khata/tracker supports q, shop, admin, status, overdue, sort and page. GET /api/khata/tracker/export.csv uses the same filters. CSV values are in paise.
- GET /api/users/{id}/ledger and GET /api/me/ledger return the live balance and pages of 50 entries and payments. Page numbering starts at zero.
- NotificationService creates payment notices in the existing notifications table. The member bell reads GET /api/notifications?filter=payments. ShopMail uses SMTP, the shared MailLayout and an HTTPS APP_DEEP_LINK with APP_DOWNLOAD_URL as fallback. BakiDelivery processes queued messages separately from the payment transaction. Successful rows are skipped. An SMTP server accepting mail immediately before a connection loss or database failure can still cause a duplicate on retry.

### Phone checks

1. Add two entries of ₹10,000 and ₹13,000 as a general user.
2. As super admin, open Baki tracker, search for the member and record ₹12,000. Verify ₹11,000 due and a partially paid balance. The oldest entry should be paid and the second should show a partial payment.
3. On the member phone, refresh Khata, check Payments and the bell, then verify the email and the shop admin's notification.
4. Try ₹11,001. Confirm it is rejected. Pay ₹11,000 and check the fully paid message.
5. Reverse the last payment with a reason. Confirm the history remains and ₹11,000 becomes due again. Check reminder limits and the separate waiver total.
6. Check tracker filters, sorting and CSV. Confirm another admin cannot view this shop and that only the super admin has payment controls.

## Existing account promotion

### One-time Render startup

Use the backend service connected to the intended production database. This requires the backend version that supports `SUPERADMIN_PROMOTE_EXISTING`. Set these four private environment variables together before startup.

- `SUPERADMIN_PROMOTE_EXISTING=true`
- `SUPERADMIN_EMAIL` with the registered email
- `SUPERADMIN_PHONE` with the registered ten-digit mobile number
- `SUPERADMIN_PASSWORD` with the current account password

This mode only promotes an enabled, verified, unlocked, top-level Admin with matching credentials. It skips promotion if a Super Admin already exists. It never creates an account. Confirm the promotion outcome in the backend logs. Remove all four variables together after the attempt, including after a mismatch. Leaving the credentials configured without the flag enables normal account creation on startup.

After success, sign in again and change the password. Check that the profile shows Super admin. If the logs indicate an existing Super Admin, verify who holds that role before making any further change.

### Interactive maintenance command

Run these commands from the project root. The first checks the local PostgreSQL profile. The second checks the configured target using process variables or backend/.env. Environment variables take precedence. Both SPRING_DATASOURCE_URL, SPRING_DATASOURCE_USERNAME, SPRING_DATASOURCE_PASSWORD and their DB_URL, DB_USERNAME, DB_PASSWORD aliases work.

```powershell
.\backend\Promote-ExistingAdmin.ps1 -Local -CheckOnly
.\backend\Promote-ExistingAdmin.ps1 -CheckOnly
```

Use a JDBC URL accessible from the computer running the script. The checks do not run migrations. After confirming the intended database, schema and account, run `.\backend\Promote-ExistingAdmin.ps1` in an interactive terminal. Enter the existing registered email, phone and current password when prompted. This command never changes the registered email or phone.
