# MoneyLife Ayra implementation and verification

## Status

Mobile source and Android export verified by automated checks. Physical microphone input, full voice playback and the updated bundle on the emulator are unverified. The emulator reported version 2.0.1, a debuggable build. The development server answered on 8081. Android subsequently timed out on process restart and returned a null accessibility root. ADB reconnection restored foreground launch status but did not prove the new JS was active. No production release was made.

## Conversation and microphone

Ayra can ask for missing details across turns. For example, “Add 500 rupees” followed by “Expense” and “Medical” retains the amount. Session context supports language changes, previous entries, corrections and undo. Confidence scores stay internal. A SQLite test verified that correcting the intended entry left a newer entry unchanged.

Tap Test mic and speak a short sample. Check the masked transcript and listen for a reply with voice enabled. This path bypasses chat and transaction writes. Android speech services may process audio. Only the emulator was connected. Its microphone permission was granted, but live speech and playback still need a device check.

## Why commands failed

- The backend rule-based chat provider returned generic English help for unmatched commands. The mobile app prepended language instructions that appeared in history. Local actions now precede the chat fallback. Display cleanup hides the old prefixes without rewriting stored history.
- Hindi and Kannada cash-payment verbs could be read as loans. Hindi speech can transcribe add as ऐड or एड. Medical in Hindi also contains the letters for yesterday. Tests check these distinctions and amount extraction.
- Clear additions once stalled on review. Recognition problems could end silently. The assistant now distinguishes device recording from server acknowledgement and reports speech failures. Home Quick Add ignores another screen's speech results.

## Implementation

21 command families plus clarification. The parser is rule-based. There is no unrestricted SQL, arbitrary HTTP executor or general-purpose language model planner. Named actions use existing services and a fixed route registry. Text and voice share planning, permission checks and review. Estimated confidence combines the matched command and available recognition confidence. Under 70 asks for another attempt, 70–89 requires review, and 90 or higher permits only allowlisted low-risk operations. Ambiguous matches and high-impact changes require review or the existing form. An expired review or changed session prevents execution.

|Family|Behavior|
|---|---|
|Open|Allowlisted screens, including Khata party filters|
|Directory|Super Admin search and prefilled staff form. Password remains in the protected form|
|Notifications|OS permission settings, with final choice on the device|
|Theme|Named theme and color aliases through the active theme provider|
|Rename|Current profile name and profile refresh|
|User|General user invitation from the authenticated shop|
|Friend|Search and add a unique person|
|Balance|Daily Income, Expenses or net for a day or month|
|Payment|Regular income and expenses, Daily ledger, personal lending and repayment|
|Report|Period totals, top category, filtered history and net income less expenses|
|Change|Review amount, category, payment and date changes on the intended entry and confirm latest-entry deletion|
|Person|Friend outstanding balance and history|
|Baki|Pending total or confirmed payment against one matching member|
|Member|Scoped user lookup, dashboard, enable or disable|
|Transfer note|Attach a note to the previous personal transfer|
|Budget|Check status or confirm a budget change|
|Goal|Confirm creating or contributing to a savings goal|
|Latest|Open most recent transaction details|
|Note|Save account-scoped local notes and scheduled device reminders|
|Notes|Display ten most recent notes|
|Disable reminder|Cancel daily reminder and persist the preference|

Personal plans resolve one name, create only if necessary, post with a client identifier, store the note, refresh balance and optionally open details. If a later step fails, verify the ledger before resubmitting. Context uses the last confirmed person in the current chat and resets on account change. The local action journal stores up to 100 metadata events and hashed duplicate keys. It is not an authoritative server audit trail. The 60-second duplicate guard is not unlimited semantic deduplication. Notes and reminder metadata use local account-scoped storage and do not sync between devices.

## Service inventory

28 existing primary method and route combinations, counting the following groups only, excluding secondary calls made inside destination screens. No backend endpoint or database schema added in this assistant pass.

- Personal transfer (2) GET and PUT /api/personal-transactions/transactions/{id}.
- Budget (3) GET /api/budgets/status, POST /api/budgets, PUT /api/budgets/{id}.
- Savings (3) GET and POST /api/goals, POST /api/goals/{id}/contribute.
- Chat (2) POST /api/ai/chat, GET /api/ai/history.
- Profile (2) GET /api/auth/me, PUT /api/me/profile.
- Personal (5) GET and POST /api/personal-transactions/friends, GET friend by ID, POST transactions, GET summary.
- Shop (5) GET and POST /api/users, POST enable and disable for a user, GET /api/admin/admins.
- Baki (2) GET /api/khata/tracker, POST /api/khata/payments.
- Regular sync (2) POST /api/sync/push, GET /api/sync/pull.
- Daily ledger sync (2) POST /api/daily-income/ledger/push, GET /api/daily-income/ledger/pull.

## Tests

- TypeScript passed. Mobile suite passed 271 tests including 23 assistant tests. Android export succeeded at mobile/dist/assistant-check-a0173df4. This is a JavaScript export, not an installed APK.
- Earlier backend run passed 44 distinct tests across Daily Income, Baki, Personal, Admin User Management and AI Chat. Initial run skipped the optional HTTP test. Rerunning the Personal suite with personalHttp enabled passed all six including the HTTP client integration.
- English, Hindi and Kannada medical examples all passed parser and real in-memory SQLite checks. Mixed-language, date, amount, follow-up, notes, balance arithmetic, account boundaries and replay cases passed targeted tests. Remote writes in mobile assistant unit tests use fixtures. Backend tests run separately against isolated test databases.
- No live customer writes, invitation emails or real financial transactions were used. Live notifications, role changes, native voice models, every accent and theme, offline recovery, latency and end-to-end production synchronization remain unverified.

## Limits

General Users remain restricted to Khata. The assistant cannot grant new roles or impersonate a General User. POST /api/khata accepts entries only from a General User with a parent admin. Manager requests for new customer debt do not silently write a personal loan. Admins can record permitted Baki payments. Staff remain subject to the existing daily scope. Global directory access stays Super Admin only. Email and phone changes route to Profile and do not implement a new OTP flow. Staff credentials and directory editing require the secure native forms. Account search is bounded by the existing first page. Full arbitrary multi-command reasoning, every natural-language phrasing, every translated fallback, streaming chat, and a full cross-device role and theme matrix remain outside verified coverage. Period calculations use MoneyLife's India time conventions. Reminder parsing supports simple weekdays, tomorrow and common times, with a 9 AM India default for date-only reminders.

## Files in the assistant work

Under mobile/src, the action implementation uses assistantConversation.ts, assistantPlan.ts, assistantTools.ts, assistantActions.ts, assistantExtra.ts, assistantDirectory.ts and assistantJournal.ts. Screen and input changes cover app/ai-chat.tsx, app/transactions.tsx, app/admin-users.tsx, app/khata.tsx, components/QuickEntryBar.tsx and voice.ts. The SQLite fixture adapts generated IDs to Expo in sqliteFixture.ts. Tests are assistantConversation.test.ts, assistantPlan.test.ts, assistantActions.test.ts, assistantTools.test.ts and assistantPersistence.test.ts.

## Screen inventory

48 screen modules plus two layouts. 32 named navigation destinations and three record-dependent destinations. Availability depends on the signed-in role. Auth, diagnostics, destructive system flows and screens needing additional context are not blanket-enabled.

|Route|Access from assistant|
|---|---|
|/add|Named destination|
|/admin|Named destination|
|/admin-audit|Named destination|
|/admin-daily|Named destination|
|/admin-income|Named destination|
|/admin-ledger|Named destination|
|/admin-summary|Named destination|
|/admin-users|Named destination|
|/admins/[id]|Requires a resolved record|
|/ai-chat|Assistant itself|
|/baki-tracker|Named destination|
|/budget-planner|Named destination|
|/capture-debug|No direct voice route|
|/capture-health|Named destination|
|/categories|Named destination|
|/daily-collection|Named destination|
|/daily-collection-all|Named destination|
|/daily-income|Named destination|
|/dashboard|Named destination|
|/delete-account|No direct voice route|
|/design-preview|Named destination|
|/forgot|No direct voice route|
|/home|Named destination|
|/import-notifications|Named destination|
|/import-sms|Named destination|
|/index|No direct voice route|
|/khata|Named destination|
|/login|No direct voice route|
|/notifications|Named destination|
|/onboarding|No direct voice route|
|/permissions|Named destination|
|/personal-transactions|Named destination|
|/profile|Named destination|
|/restore|No direct voice route|
|/savings-goals|Named destination|
|/scan-receipt|Named destination|
|/search|No direct voice route|
|/set-password|No direct voice route|
|/settings|Named destination|
|/shop-dashboard|Named destination|
|/shop-profile|Named destination|
|/signup|No direct voice route|
|/success|No direct voice route|
|/transaction-details|Requires a resolved record|
|/transactions|Named destination|
|/users|Named destination|
|/users/[id]|Requires a resolved record|
|/verify|No direct voice route|
