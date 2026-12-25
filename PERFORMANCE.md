# Expense Tracker performance verification

The [static inventory](PERFORMANCE-INVENTORY.md) covers 225 mobile source files including 50 route and layout files, plus 161 HTTP method mapping annotations in the working tree. These counts include local work outside this commit. They are source counts, not 161 individually timed APIs. No production credentials, personal data, or financial values were collected.

## Mobile comparison

| Path | Before | After | Difference | Evidence |
|---|---:|---:|---|---|
| Home, concurrent reads | 150 calls in 475 ms | 30 calls in 477 ms | 120 fewer requests, no latency gain | Node, 30 sequential batches of 5 simultaneous identical GETs, 10 ms simulated network |
| Normal launch animation gate | 450 ms | 0 ms | Navigation can proceed while animation runs | Control flow only, excludes actual device startup |
| Successful authenticated cold launch | 2 profile calls | 1 when same token within 5 s | One avoided round trip | One-use result after server validation. Login and later checks still fetch |
| Dashboard bounded range | 4 SQLite range reads | 2 | Current range reused across three calculations | Source and reader test |
| Dashboard pull | 2 sync attempts | 1 | Avoids follow-up sync | Source review |
| Restore progress | 400 ms interval | 1000 ms interval | No overlapping reads, spinner stops on failure | Source review |
| HTTP body stalls | no app deadline in shared transport | 10 s profile, 45 s other requests | Bounded individual fetch and body read | Abort and stalled-body tests |
| Updates | automatic native and manual JS checks | JS check only in new binary | Removes redundant launch check | Config review, manual restart prompt retained |

Only simultaneous plain authenticated GETs through apiFetch share results. Identity includes server, token and path. Settled entries are released. Custom options and writes stay independent. Writes clear shared work at start and completion. No automatic retries of financial writes were added. A timeout does not establish whether the server applied a write. Check state before retrying. Paging, retries, device storage and the OS can still add delays beyond one request.

Home and Dashboard now expose a retry message on failed reads. Stale Dashboard work is invalidated on blur. Unchanged role snapshots no longer notify subscribers. The personal CSV export in the existing untracked feature uses the same timeout locally and remains outside this commit.

SQLite EXPLAIN QUERY PLAN on a synthetic table with the existing idx_find_tx showed only deleted and an upper date bound before. Both date bounds now constrain the index when a start date is supplied. All-time queries retain their open start. No new indexes or migrations. No measured memory or frame-rate claim.

## Backend comparison

Profile stats and Dashboard overview now calculate the same three totals in one scoped aggregate instead of four sum queries each. The existing local Personal Transactions deduction remains separate. BenchmarkBalances uses 10,000 synthetic transaction rows per user with five warm-ups and 30 timed MockMvc calls per route. It asserts the balance on each response. Timings include the test helper and H2, exclude network, and are sensitive to concurrent builds. Other integration measurements use three or five warm calls and their existing fixtures. They are regression signals only.

| API | Initial ms | Full run ms | Separate repeat ms |
|---|---:|---:|---:|
| Profile stats p50 / p95 | 16.34 / 20.69 | 14.22 / 33.45 | 13.13 / 17.88 |
| Dashboard overview p50 / p95 | 16.54 / 20.46 | 14.98 / 22.93 | 15.58 / 20.31 |
| Baki ledger | 33.46 | 80.78 | 103.01 |
| Baki tracker | 18.63 | 43.77 | 58.05 |
| Khata list | 9.21 | 46.85 | 240.49 |
| Khata summary | 3.14 | 8.80 | 40.93 |
| Home summary | 3.34 | 16.56 | 29.11 |
| User dashboard | 4.42 | 24.61 | 91.10 |
| Collection search | 19.34 | 61.87 | 319.61 |
| Collection summary | 16.49 | 46.69 | 233.94 |
| Daily income list | 23.08 | 103.95 | 83.89 |
| Daily income summary | 22.77 | 80.92 | 92.27 |

The first post-change focused run during concurrent builds recorded 37.25 / 81.46 ms and 44.41 / 98.99 ms for Profile and Dashboard. The full run lowered their medians by 2.12 and 1.56 ms while p95 rose by 12.76 and 2.47 ms. Other endpoint means also rose during the full run. These differences cannot be attributed solely to the code. Two endpoints were directly optimized. No reliable production slow-endpoint count is available.

Three production GETs to the public Render health route took 1336, 384 and 397 ms end to end, all HTTP 200. No deploy occurred. These checks measure connectivity from this machine. They establish neither an authenticated API baseline nor a cold start. The Render blueprint specifies free hosting. Actual region, service sleep state, production database latency, queueing, JVM startup and per-request auth, SQL, serialization and transfer breakdowns remain unverified. No paid changes or keep-alive traffic.

## Verification

Maven package including the loopback Personal Transactions test passed 210 tests, zero failures, errors or skips. The mobile suite passed 217 tests after updating both Khata fixture instances to inject the transport. Tests were run on the working tree, which also contained existing feature work. The isolated commit excludes those feature edits.

The separate repeat ran during native C++ compilation. Collection search exceeded 250 ms in this run. The Khata list also exceeded the simple read target. Recheck using representative PostgreSQL fixtures on an idle host before attributing those results to the database.

TypeScript passed. Android export produced a 6.2 MB Hermes bundle under mobile/dist/performance-4fc1dffa. The backend artifact is backend/target/expense-tracker-backend-0.0.1-SNAPSHOT.jar.

## Remaining checks

No on-device launch, authenticated screen traversal, complete offline recovery, update download, background task replay, frame profiling, heap profiling or visual sweep of the 20 themes was performed. Existing font, theme, capture, reminder and payment rules were left in place. The inventory is a static audit, not proof that every loading path succeeds. Check launch and restore on slow and offline connections, rapid tab switches, retries, role changes, Dashboard date filters, exports and Personal Transactions after reconnecting. Verify release signing separately before distribution.

## Local Android test build

Gradle assembleRelease succeeded in 16m 35s after the native compilation workaround. The artifact is mobile/android/app/build/outputs/apk/release/app-release.apk (62,004,252 bytes). Android build tools verified APK Signature Scheme v2, package com.nextenti.expensetracker version 2.0.1, ARM64 only. Archive checks found lib/arm64-v8a/libappmodules.so and assets/index.android.bundle. The existing release configuration signs with the debug key. This is a local test artifact. No installation, production signing, publication or deployment was performed.

SHA-256 C0B134E516677E41D49F67660D0831B9E63D9D3004957AC7ACA52ED12AD4B23C

Release lint was excluded because Android lint dependencies were unavailable offline. The Windows SDK Ninja 1.10.2 rejected a generated Gesture Handler object path longer than 260 characters. In the generated ARM64 CMake build directory, configuring with -DCMAKE_OBJECT_PATH_MAX=280 produced shorter hashed names. Ninja built all 94 steps for appmodules and the four requested codegen targets. Gradle reused those outputs with the app ARM64 configure and compile tasks excluded. This cache adjustment does not persist across clean native builds. No keystore changes.
