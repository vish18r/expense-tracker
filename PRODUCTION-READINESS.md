# MoneyLife production readiness assessment

31 December 2026 · Local verification · **Release decision pending**

The mobile application, Spring services, SQL migrations and deployment files were reviewed. The deployed Render configuration, device fleet, managed database, secrets store and live traffic were outside the test environment. No production writes, deployment, credential changes, paid resources or scheduled tasks were performed.

Completed means implemented and checked for the scope described. Partially Completed means the named gap still matters. Pending means no working deployment or verification exists for that control. Not Applicable is reserved for controls outside the product scope. All 20 controls apply.

## Audit and implementation

| # | Control | Before | After | Evidence and remaining work |
|---|---|---|---|---|
| 1 | Redis caching | Partial | Partially Completed | Spring's internal category call bypassed caching. A separate reader now uses the proxy. Caffeine is bounded to 1,000 users. Optional Redis uses typed JSON, user UUID keys, a 10-minute TTL and write/sync eviction. Warm local reads and Redis outage fallback tested. Verify live Redis hits, invalidation across instances and reconnect behavior. |
| 2 | Search debounce | Partial | Completed | Existing shared, directory and friend searches delay network requests. Directory now aborts superseded requests, including pending response reads. Local searches remain immediate. |
| 3 | Lazy loading | Partial | Partially Completed | The Add screen imports the picker on demand. Directory list rendering is windowed and user cards render in batches of 15. Native bundle splitting and image memory on large devices were not measured. |
| 4 | Pagination | Partial | Partially Completed | Existing directory and personal APIs page records. Fixed category offset overflow and tested the 100-row cap. User management renders 15 at a time from 100-row server pages. Notification refresh still drains pages to preserve offline counts. |
| 5 | Skeleton loaders | Partial | Partially Completed | Reused the shared skeleton on the user directory. Existing user and personal screens have placeholders. No exhaustive device walkthrough. |
| 6 | Optimistic UI | Partial | Partially Completed | Confirmed friend archive/restore now overlays pending state and removes it on rejection. Parallel repeats for the same friend are blocked. Existing offline inbox retry remains. Device-level rollback verification pending. Financial writes still require authoritative confirmation. |
| 7 | Responsive layout | Partial | Partially Completed | Directory list width capped and user actions wrap. Check small screens, font scaling, tablets and desktop in release builds. |
| 8 | Empty states | Partial | Partially Completed | User management distinguishes empty results from no matches on the current page. Existing empty directory and personal states retained. Other screens need visual coverage. |
| 9 | Password hashing | Present | Completed | Existing BCrypt retained. Password authentication and login security regression suites passed. No password migration. |
| 10 | API key protection | Partial | Partially Completed | Only backend/.env.example matched tracked environment files. Targeted mobile text scan found no configured server secret markers. Rotate any credentials disclosed outside the secret store, review history and inspect release artifacts before launch. |
| 11 | RBAC | Present | Completed | Preserved backend role checks and scoped access. Admin security, group permissions, transaction isolation and cache ownership tests passed. Recheck deployed identities in staging. |
| 12 | SQL safety | Partial | Partially Completed | Reviewed representative bound parameters and allowlisted Baki sort expressions. No full independent audit of every dynamic statement. 71 index declarations found in migrations. Production query plans were unavailable. |
| 13 | Rate limits | Partial | Partially Completed | Existing authentication and invitation windows now expire inactive keys and bound memory. Limits remain per process. Verify shared enforcement and capacity before scaling. |
| 14 | Load balancing | Missing | Pending | Repository describes one free web service. No multi-instance routing test. Coordinate rate limits, WebSockets and scheduled jobs before enabling additional replicas. |
| 15 | Background jobs | Partial | Partially Completed | Reused the Spring executor with 2–8 workers and 100 queued tasks. Scheduled reminders and retention exist. Verify durability, retries and single execution across replicas. |
| 16 | Circuit breakers | Missing | Partially Completed | Best-effort push pauses after five transient errors and permits a recovery probe after 30 seconds. Unit tested. Skipped pushes are not replayed. Other dependencies need failure drills. |
| 17 | Idempotency | Partial | Partially Completed | Existing client IDs, ledger atomicity and personal transaction protections retained. Baki, ledger, personal HTTP and sync tests passed. Concurrent retry coverage across every payment and submission path remains incomplete. |
| 18 | Automatic backups | Missing | Partially Completed | Added a scheduled job template and an archive writer. PostgreSQL 16 synthetic restore passed. No live schedule, off-site retention, real dataset recovery or recovery time target verified. |
| 19 | API timeouts | Partial | Partially Completed | Preserved mobile 10-second profile and 45-second shared deadlines. Added 3-second connect and 10-second read defaults to Spring RestClient and push, 5/10/10-second SMTP bounds and 300 ms Redis limits. Test slow providers and any custom overrides in staging. |
| 20 | Automatic rollback | Missing | Partially Completed | Render blueprint now checks /api/health. This endpoint reports process availability only. Unhealthy rollout protection requires applying the blueprint. Post-release regression rollback and database compatibility drills remain pending. |

## Test evidence

- Mobile passed 276 tests and TypeScript compilation. Android Expo export produced metadata and a bundle under mobile/dist/readiness-f457d513. No APK installation, visual test or release signing was performed.
- Backend passed 216 tests with zero failures, errors or skips. The test profile used H2. Suites include AdminSecurity (7), LoginSecurity (8), PasswordAuth (7), GroupPermission (2), TransactionScoping (3), CategoryScoping (4), LedgerAtomicity (2), Baki (6) and Personal (6). These are regression tests, not a penetration test.
- A local HTTP test used a random loopback port, four synthetic users with 25 categories each, 20 rows per page, a warm-up per user, eight workers and 240 successful authenticated GETs. Throughput was 1,414.7 requests/second, p50 5.2 ms, p95 8.7 ms and p99 16.4 ms. This short warm-cache burst excludes internet latency, production PostgreSQL, sustained traffic, concurrent writes and cold starts. It cannot substantiate an all-API latency guarantee.
- A separate Redis failure test selected the Redis manager and an unavailable loopback port. Category creation and reads succeeded through the database. A failed eviction can leave a stale category until expiry. Balances, access decisions and payments do not use this cache.
- PostgreSQL 16.11 restored a synthetic custom-format dump into a second empty database and verified 1,000 rows with checksum 500500. The test server stopped. Temporary drill files remain in the OS temporary directory.

## Reproduction

Use a clean test shell without production environment variables or service credentials. Run these in the indicated directories.

~~~powershell
Set-Location mobile
npx.cmd tsc --noEmit
npm.cmd test
npx.cmd expo export --platform android --output-dir dist/readiness-next
Set-Location ../backend
$env:SPRING_PROFILES_ACTIVE='test'
$env:SPRING_DATASOURCE_URL='jdbc:h2:mem:testdb;DB_CLOSE_DELAY=-1'
$env:SPRING_CACHE_TYPE='caffeine'
mvn.cmd "-DpersonalHttp=true" "-DlocalLoad=true" test
python -B ops/restore_drill.py
~~~

The drill requires PostgreSQL 16 client and server tools on PATH and an unprivileged user. It creates a new private test cluster, binds only to loopback, and never accepts a live database address. Use a fresh output folder on each export.

## Operational gates

1. Rotate previously disclosed credentials. Verify least-privilege database access and secret injection. Review both the release bundle and logs.
2. For shared caching, provision a private Redis instance per environment. Set SPRING_CACHE_TYPE to redis and SPRING_DATA_REDIS_URL through the secret store using TLS. Verify two replicas see category updates after CRUD and sync, simulate a missed eviction, and measure outage latency. Leave Caffeine enabled while running single-instance without Redis.
3. Configure backend/ops/backup.cron.example on a protected runner with PostgreSQL client tools, a private libpq service and an existing encrypted mount. The example runs at 02:15 runner time. Only accept dumps with a matching .ready marker. Alert on errors or missing daily markers. Require independent retention, encrypted off-site storage and a full application restore in an isolated environment. Archive inspection alone does not establish recoverability. [Render backup capabilities](https://render.com/docs/postgresql-backups) depend on the actual database plan.
4. Verify the staging blueprint, database migrations and compatibility with the prior image. Exercise an unhealthy revision and a post-release regression separately. [Render health checks](https://render.com/docs/health-checks) can keep the previous instances serving during a failed rollout. They cannot reverse schema or data changes.
5. Run staging load tests for login, sync, reports, high-volume lists and duplicate-safe writes with representative PostgreSQL data. Collect error rates, latency percentiles, heap, connection-pool wait, query plans and provider timing. Test [replica scaling](https://render.com/docs/scaling) only after handling shared state. Validate graceful shutdown and pending jobs.

## Files touched by this work

- Mobile API transport and directory in api/admin.ts, api/authedRequest.ts, app/admin-users.tsx and app/users.tsx. Picker loading in app/add.tsx. Friend status in app/personal-transactions.tsx and components/PersonalCards.tsx.
- Spring dependencies and settings in backend/pom.xml, application.properties, CacheConfig, HttpDeadlines, CategoryReader, CategoryService, SyncService, RateLimiter, PushNotificationService and PushCircuit.
- Verification in CategoryLoadTest, CategoryScopingIntegrationTest, CacheFailureTest and PushCircuitTest. Operations in backend/ops and render.yaml.
