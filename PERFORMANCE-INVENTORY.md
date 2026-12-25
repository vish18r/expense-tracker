# Performance inventory

Static indicators only. Counts include references in declarations and imports. No latency inferred from source. Includes local feature work present during testing.

## Mobile

|Source|Focus effects|Effects|Load indicators|Requests|List containers|Motion|
|---|---:|---:|---:|---:|---:|---:|
|accountDeletion.ts|0|0|0|0|0|0|
|accountWipe.ts|0|0|0|1|0|0|
|addOpenStore.ts|0|0|0|0|0|0|
|adminQuery.ts|0|0|0|0|0|0|
|adminTypes.ts|0|0|0|0|0|0|
|afterLogin.ts|0|0|0|0|0|0|
|api/account.ts|0|0|0|3|0|0|
|api/admin.ts|0|0|0|6|0|0|
|api/ai.ts|0|0|0|2|0|0|
|api/appearance.ts|0|0|0|2|0|0|
|api/authedRequest.ts|0|0|0|2|0|0|
|api/budgets.ts|0|0|0|3|0|0|
|api/client.ts|0|0|0|21|0|0|
|api/goals.ts|0|0|0|5|0|0|
|api/insights.ts|0|0|0|1|0|0|
|api/ledger.ts|0|0|0|3|0|0|
|api/notifications.ts|0|0|0|3|0|0|
|api/payees.ts|0|0|0|3|0|0|
|api/personal.ts|1|0|0|2|0|0|
|api/profile.ts|0|0|0|2|0|0|
|api/receipts.ts|0|0|0|1|0|0|
|app/(tabs)/_layout.tsx|0|1|0|0|0|0|
|app/(tabs)/dashboard.tsx|1|0|5|0|1|0|
|app/(tabs)/home.tsx|1|0|11|0|2|2|
|app/(tabs)/profile.tsx|1|0|0|0|2|0|
|app/_layout.tsx|0|9|0|0|0|3|
|app/add.tsx|0|3|0|0|1|0|
|app/admin-audit.tsx|1|0|5|0|1|0|
|app/admin-daily.tsx|0|0|0|0|0|0|
|app/admin-income.tsx|0|0|0|0|0|0|
|app/admin-ledger.tsx|1|1|9|0|4|0|
|app/admin-summary.tsx|1|0|7|0|1|0|
|app/admin-users.tsx|1|0|14|0|2|0|
|app/admin.tsx|0|0|0|0|0|0|
|app/admins/[id].tsx|0|0|0|0|0|0|
|app/ai-chat.tsx|1|2|0|1|2|0|
|app/baki-tracker.tsx|2|1|3|2|0|3|
|app/budget-planner.tsx|1|0|9|0|2|0|
|app/capture-debug.tsx|0|1|0|0|1|0|
|app/capture-health.tsx|1|0|0|0|1|0|
|app/categories.tsx|1|0|0|0|2|0|
|app/daily-collection-all.tsx|1|0|0|0|1|0|
|app/daily-collection.tsx|2|4|0|1|2|3|
|app/daily-income.tsx|2|2|4|0|2|2|
|app/delete-account.tsx|0|0|5|0|1|0|
|app/design-preview.tsx|0|0|0|0|1|0|
|app/forgot.tsx|0|0|0|0|1|0|
|app/import-notifications.tsx|1|0|0|0|1|0|
|app/import-sms.tsx|0|0|5|0|1|0|
|app/index.tsx|0|2|0|0|0|5|
|app/khata.tsx|0|2|0|8|0|0|
|app/login.tsx|1|0|5|0|1|4|
|app/notifications.tsx|1|0|4|0|1|0|
|app/onboarding.tsx|0|0|0|0|2|3|
|app/permissions.tsx|1|0|0|0|0|2|
|app/personal-transactions.tsx|2|1|6|0|2|0|
|app/restore.tsx|0|1|2|0|0|0|
|app/savings-goals.tsx|1|0|10|0|2|0|
|app/scan-receipt.tsx|0|2|5|0|0|7|
|app/search.tsx|0|0|0|0|0|0|
|app/set-password.tsx|1|0|3|1|0|2|
|app/settings.tsx|2|0|0|0|1|0|
|app/shop-dashboard.tsx|0|0|0|0|0|0|
|app/shop-profile.tsx|0|0|0|0|0|0|
|app/signup.tsx|0|1|0|0|2|0|
|app/success.tsx|0|2|0|0|1|7|
|app/transaction-details.tsx|1|0|0|0|1|0|
|app/transactions.tsx|1|0|5|0|1|0|
|app/users/[id].tsx|0|0|0|0|0|0|
|app/users.tsx|0|1|3|5|0|0|
|app/verify.tsx|0|1|0|0|1|0|
|appUpdate.ts|0|0|0|0|0|0|
|baki.ts|0|0|0|0|0|0|
|brand.ts|0|0|0|0|0|0|
|captureApps.ts|0|0|0|0|0|0|
|captureCounters.ts|0|0|0|0|0|0|
|captureDebug.ts|0|0|0|0|0|0|
|captureHealthStore.ts|0|0|0|0|0|0|
|captureTrace.ts|0|0|0|0|0|0|
|categoryIcons.ts|0|0|0|0|0|0|
|categoryIconStore.ts|0|0|0|0|0|0|
|categoryStyle.ts|0|0|0|0|0|0|
|collectionChanges.ts|0|0|0|2|0|0|
|collectionEntry.ts|0|0|0|0|0|0|
|collectionEvents.ts|0|0|0|0|0|0|
|collectionStats.ts|0|0|0|0|0|0|
|components/add/Confetti.tsx|0|1|0|0|0|3|
|components/admin/adminFailure.ts|0|0|0|0|0|0|
|components/admin/AdminScreen.tsx|0|1|2|0|0|0|
|components/admin/MustChangeGate.tsx|0|1|0|0|0|0|
|components/AppHeader.tsx|1|0|0|0|0|2|
|components/AppLockGate.tsx|0|2|0|0|0|0|
|components/AuthHeaderBand.tsx|0|0|0|0|0|0|
|components/Baki.tsx|0|2|2|3|0|0|
|components/Button.tsx|0|0|2|0|0|4|
|components/chat/Bubble.tsx|0|0|0|0|0|2|
|components/chat/ReplyCards.tsx|0|0|0|0|0|0|
|components/chat/ThinkingDots.tsx|0|1|0|0|0|6|
|components/Checkbox.tsx|0|0|0|0|0|0|
|components/confirmLogout.ts|0|0|0|1|0|0|
|components/FadeSlideIn.tsx|0|0|0|0|0|2|
|components/HamburgerButton.tsx|0|0|0|0|0|0|
|components/home/AccountMenu.tsx|0|0|0|0|1|0|
|components/home/BalanceCard.tsx|0|1|0|0|0|4|
|components/home/BudgetCard.tsx|0|0|0|0|0|0|
|components/home/categoryColor.ts|0|0|0|0|0|0|
|components/home/CollectionCard.tsx|1|0|0|0|0|0|
|components/home/HomeHeader.tsx|0|0|0|0|0|0|
|components/home/ProgressRow.tsx|0|0|0|0|0|0|
|components/home/TxRow.tsx|0|0|0|0|0|4|
|components/home/unread.ts|0|0|0|1|0|0|
|components/home/WeekSpendCard.tsx|0|1|0|0|0|3|
|components/IncomeSheet.tsx|0|1|0|0|1|4|
|components/IncomeSources.tsx|0|0|3|0|0|2|
|components/insights/CategoryBar.tsx|0|1|0|0|0|3|
|components/insights/DonutChart.tsx|0|1|0|0|0|6|
|components/insights/GroupedBarChart.tsx|0|1|0|0|0|3|
|components/insights/LineChart.tsx|0|1|0|0|0|3|
|components/insights/RangeChips.tsx|0|0|0|0|0|0|
|components/insights/SegmentedControl.tsx|0|1|0|0|0|3|
|components/MemberBook.tsx|0|2|7|1|2|0|
|components/OfflineBanner.tsx|0|0|0|0|0|2|
|components/PasswordField.tsx|0|0|0|0|0|0|
|components/PermissionsHost.tsx|0|1|0|0|0|0|
|components/PersonalCards.tsx|0|0|0|0|0|0|
|components/PersonalForm.tsx|0|2|0|0|1|2|
|components/PhoneField.tsx|0|0|0|0|0|0|
|components/PrimaryButton.tsx|0|0|0|0|0|0|
|components/QuickEntryBar.tsx|0|0|2|0|0|0|
|components/RefreshStatus.tsx|0|0|0|0|0|0|
|components/ReminderBanner.tsx|0|0|0|0|0|0|
|components/RenamePayeeHost.tsx|0|2|0|0|0|0|
|components/RoleGuard.tsx|0|1|0|0|0|0|
|components/SearchBar.tsx|0|2|0|0|1|0|
|components/SearchResults.tsx|0|2|0|2|1|0|
|components/ShopReport.tsx|0|2|5|7|2|0|
|components/ShopUI.tsx|0|1|0|0|2|8|
|components/SideMenu.tsx|0|1|0|0|1|11|
|components/SideMenuHost.tsx|0|0|0|0|0|0|
|components/SyncStatusLabel.tsx|0|1|0|0|0|0|
|components/TextField.tsx|0|1|0|0|0|5|
|components/ViewedDashboard.tsx|0|1|8|2|0|0|
|dailyCloudSync.ts|0|0|0|6|0|0|
|db.ts|0|0|0|0|0|0|
|fingerprint.ts|0|0|0|0|0|0|
|format.ts|0|0|0|0|0|0|
|googleSignIn.ts|0|0|0|0|0|0|
|greeting.ts|0|0|0|0|0|0|
|incomeStats.ts|0|0|0|0|0|0|
|incomeStore.ts|0|0|0|0|0|0|
|ledgerStatus.ts|0|0|0|0|0|0|
|ledgerSync.ts|0|0|0|1|0|0|
|ledgerSyncEngine.ts|0|0|0|0|0|0|
|memberBook.ts|0|0|0|0|0|0|
|menuItems.ts|0|0|0|0|0|0|
|motion.ts|0|0|0|0|0|0|
|motionPrefs.ts|0|0|0|0|0|0|
|noticeModel.ts|0|0|0|0|0|0|
|notificationHeadlessTask.ts|0|0|0|0|0|0|
|notificationParser.ts|0|0|0|0|0|0|
|notifications.ts|0|0|0|0|0|0|
|onboarding.ts|0|0|0|0|0|0|
|passwordRules.ts|0|0|0|0|0|0|
|payeeStore.ts|0|0|0|0|0|0|
|paytmBusiness.ts|0|0|0|0|0|0|
|permissionsSetup.ts|0|0|0|0|0|0|
|personal.ts|0|0|0|0|0|0|
|printPaytmList.ts|0|0|0|0|0|0|
|pullRefresh.ts|0|0|0|0|0|0|
|quickEntry.ts|0|0|0|0|0|0|
|receiptOcr.ts|0|0|0|0|0|0|
|receiptStorage.ts|0|0|0|0|0|0|
|reminders.ts|0|0|0|0|0|0|
|search.ts|0|0|0|0|0|0|
|sessionExit.ts|0|0|0|0|0|0|
|shop.ts|0|0|0|6|0|0|
|sideMenuStore.ts|0|0|0|0|0|0|
|sms.ts|0|0|0|1|0|0|
|smsImportDedup.ts|0|0|0|0|0|0|
|smsParser.ts|0|0|0|0|0|0|
|smsScanToday.ts|0|0|0|0|0|0|
|sqliteFixture.ts|0|0|0|0|0|0|
|sync.ts|0|0|0|0|0|0|
|syncEngine.ts|0|0|0|0|0|0|
|syncRules.ts|0|0|0|0|0|0|
|syncStatus.ts|0|0|0|0|0|0|
|syncTriggers.ts|0|0|0|0|0|0|
|theme/colors.ts|0|0|0|0|0|0|
|theme/FontContext.tsx|0|0|0|0|0|0|
|theme.ts|0|0|0|0|0|0|
|themeChoice.ts|0|0|0|0|0|0|
|themeMode.tsx|0|2|0|0|0|0|
|typography.ts|0|0|0|0|0|0|
|ui/AnimatedNumber.tsx|0|1|0|0|0|2|
|ui/AppText.tsx|0|0|0|0|0|1|
|ui/BrandRefresh.tsx|0|1|0|0|0|7|
|ui/CategoryGlyph.tsx|0|0|0|0|0|0|
|ui/Chip.tsx|0|1|0|0|0|3|
|ui/FreshHighlight.tsx|0|0|0|0|0|1|
|ui/Gallery.tsx|0|0|0|0|2|0|
|ui/galleryCases.ts|0|0|0|0|0|0|
|ui/kit.tsx|0|0|0|0|1|8|
|ui/layout.ts|0|0|0|0|0|0|
|ui/layoutAudit.ts|0|0|0|0|0|0|
|ui/Logo.tsx|0|0|0|0|0|0|
|ui/motion.ts|0|0|0|0|0|0|
|ui/Overlay.tsx|0|0|0|0|0|2|
|ui/PressableScale.tsx|0|0|0|0|0|5|
|ui/RollingAmount.tsx|0|1|0|0|0|4|
|ui/Screen.tsx|0|0|0|0|0|2|
|ui/screenMotion.ts|0|0|0|0|0|0|
|ui/SelectionRing.tsx|0|1|0|0|0|3|
|ui/sheetDrag.tsx|0|0|0|0|0|2|
|ui/Skeleton.tsx|0|1|1|0|0|5|
|ui/Stagger.tsx|0|0|0|0|0|2|
|ui/TabBar.tsx|0|2|0|0|0|7|
|ui/useMotion.ts|0|2|0|0|0|6|
|ui/useMotionOn.ts|0|0|0|0|0|0|
|useRole.ts|0|1|0|0|0|0|
|useSyncStatus.ts|0|0|0|0|0|0|
|utils/chartBuckets.ts|0|0|0|0|0|0|
|utils/groupByDay.ts|0|0|0|0|0|0|
|utils/payee.ts|0|0|0|0|0|0|
|utils/validators.ts|0|0|0|0|0|0|
|viewRoutes.ts|0|0|0|0|0|0|

## Backend

Mapping annotations by source location. Paths are local to the controller. Aliases and multiple paths can share an annotation. Query markers include repository calls and SQL helpers.

|Source|Method|Annotation path or constant|Query markers in file|
|---|---|---|---:|
|AccountController.java L29|DELETE|consumes = MediaType.APPLICATION_JSON_VALUE|0|
|AdminUserController.java L55|POST|/users|0|
|AdminUserController.java L63|GET|/users|0|
|AdminUserController.java L69|PUT|/users/{id}/disable|0|
|AdminUserController.java L76|PUT|/users/{id}/enable|0|
|AdminUserController.java L83|POST|/users/{id}/reset-password|0|
|AdminUserController.java L93|DELETE|/users/{id}|0|
|AdminUserController.java L103|GET|/audit|0|
|AiChatController.java L37|POST|/chat|0|
|AiChatController.java L43|GET|/history|0|
|AiChatController.java L50|GET|/insights|0|
|AuthController.java L56|POST|/signup|0|
|AuthController.java L85|POST|/request-otp|0|
|AuthController.java L108|POST|/verify-otp|0|
|GoogleAuthController.java L42|POST|/google|0|
|PasswordAuthController.java L67|POST|/register|0|
|PasswordAuthController.java L101|POST|/send-email-code|0|
|PasswordAuthController.java L129|POST|/confirm-email-code|0|
|PasswordAuthController.java L156|POST|/verify-email|0|
|PasswordAuthController.java L183|POST|/login|0|
|PasswordAuthController.java L226|POST|/change-password|0|
|PasswordAuthController.java L254|POST|/forgot-password|0|
|BudgetController.java L28|POST|/|1|
|BudgetController.java L34|GET|/|1|
|BudgetController.java L40|GET|/status|1|
|BudgetController.java L46|PUT|/{id}|1|
|BudgetController.java L52|DELETE|/{id}|1|
|CapturedPaymentController.java L32|POST|/api/captured-payments/push|0|
|CapturedPaymentController.java L40|GET|/api/captured-payments/pull|0|
|CategoryController.java L68|GET|produces = MediaType.APPLICATION_JSON_VALUE|1|
|CategoryController.java L86|GET|/{id}|1|
|CategoryController.java L102|POST|produces = MediaType.APPLICATION_JSON_VALUE|1|
|CategoryController.java L122|PUT|/{id}|1|
|CategoryController.java L143|DELETE|/{id}|1|
|AdminDailyController.java L21|GET|/|0|
|AdminDailyController.java L25|GET|/summary|0|
|AdminDailyController.java L30|POST|/{id}/void|0|
|AdminDailyController.java L34|POST|/{id}/restore|0|
|AdminDailyController.java L38|GET|/{id}/audit|0|
|AdminDailyController.java L42|GET|/export.csv|0|
|AdminDailyController.java L47|POST|/closing|0|
|AdminDailyController.java L51|POST|/share-total|0|
|DailyCollectionController.java L37|POST|/api/daily-collection/push|0|
|DailyCollectionController.java L45|GET|/api/daily-collection/pull|0|
|DailyCollectionController.java L53|GET|{/api/daily-collection/summary|0|
|DailyCollectionController.java L59|POST|/api/daily-collection/sources/push|0|
|DailyCollectionController.java L64|GET|/api/daily-collection/sources/pull|0|
|DailyCollectionController.java L69|GET|{/api/search|0|
|DailyCollectionController.java L74|GET|/api/daily-collection/shop-total|0|
|DailyIncomeController.java L23|GET|/|0|
|DailyIncomeController.java L27|POST|/|0|
|DailyIncomeController.java L31|PUT|/{clientId}|0|
|DailyIncomeController.java L36|DELETE|/{clientId}|0|
|DailyIncomeController.java L40|POST|/push|0|
|DailyIncomeController.java L44|GET|/pull|0|
|DailyIncomeController.java L48|GET|{/sources|0|
|DailyIncomeController.java L52|POST|/sources|0|
|DailyIncomeController.java L56|POST|/sources/push|0|
|DailyIncomeController.java L72|GET|/|0|
|DailyIncomeController.java L76|GET|/summary|0|
|DailyIncomeController.java L80|GET|/export.csv|0|
|DailyIncomeController.java L84|GET|/{id}/audit|0|
|DailyIncomeController.java L88|POST|/{id}/{action:void|restore}|0|
|DashboardController.java L52|GET|/api/dashboard|0|
|DashboardController.java L70|GET|/api/dashboard/overview|0|
|GoalController.java L28|GET|/|1|
|GoalController.java L34|POST|/|1|
|GoalController.java L40|PUT|/{id}|1|
|GoalController.java L46|POST|/{id}/contribute|1|
|GoalController.java L52|DELETE|/{id}|1|
|GroupController.java L61|POST|produces = MediaType.APPLICATION_JSON_VALUE|0|
|GroupController.java L78|GET|/{id}|0|
|GroupController.java L94|GET|/{id}/members|0|
|GroupController.java L112|POST|/{id}/invite|0|
|GroupController.java L133|PUT|/{id}/members/{memberId}|0|
|GroupController.java L154|DELETE|/{id}/members/{memberId}|0|
|HealthController.java L14|GET|/api/health|0|
|InsightsController.java L26|GET|/api/insights|0|
|LedgerController.java L49|POST|consumes = MediaType.APPLICATION_JSON_VALUE|0|
|LedgerController.java L57|GET|/today|0|
|LedgerController.java L63|GET|produces = MediaType.APPLICATION_JSON_VALUE|0|
|LedgerController.java L77|GET|/summary|0|
|LedgerController.java L85|POST|/{id}/reverse|0|
|NotificationController.java L30|GET|produces = MediaType.APPLICATION_JSON_VALUE|0|
|NotificationController.java L46|GET|/unread-count|0|
|NotificationController.java L51|DELETE|/{id}|0|
|PayeeController.java L29|GET|/api/payees|0|
|PayeeController.java L35|PUT|/api/payees|0|
|ProfileController.java L30|GET|/profile|0|
|ProfileController.java L35|PUT|/profile|0|
|ProfileController.java L43|GET|/stats|0|
|DeleteAccountPageController.java L26|GET|/delete-account|0|
|DeviceController.java L58|POST|/register|2|
|ReceiptController.java L23|POST|/api/receipts/parse|0|
|UserSettingsController.java L28|GET|/api/me/settings|0|
|UserSettingsController.java L34|PUT|/api/me/settings|0|
|UserSettingsController.java L42|GET|/api/me/appearance|0|
|UserSettingsController.java L48|PUT|/api/me/appearance|0|
|SyncController.java L57|POST|/api/sync/push|0|
|SyncController.java L74|GET|/api/sync/pull|0|
|SyncController.java L97|GET|/api/backup|0|
|SyncSummaryController.java L25|GET|/api/sync/summary|0|
|TransactionController.java L97|GET|/api/transactions|1|
|TransactionController.java L122|GET|/api/transactions/grouped|1|
|TransactionController.java L144|GET|/api/transactions/{id}|1|
|TransactionController.java L160|POST|/api/transactions|1|
|TransactionController.java L193|GET|/api/transactions/duplicates|1|
|TransactionController.java L210|POST|/api/transactions/duplicates/remove|1|
|TransactionController.java L229|POST|/api/transactions/quick|1|
|TransactionController.java L250|POST|/api/transactions/merge|1|
|TransactionController.java L271|PUT|/api/transactions/{id}|1|
|TransactionController.java L292|DELETE|/api/transactions/{id}|1|
|TransactionController.java L309|GET|/api/summary|1|
|UserController.java L44|GET|/me|1|
|UserReminderController.java L50|GET|/reminder|0|
|UserReminderController.java L59|PUT|/reminder|0|
|UserReminderController.java L75|POST|/reminder-email/request|0|
|UserReminderController.java L89|POST|/reminder-email/verify|0|
|BakiDelivery.java|?|Data access|4|
|BakiLedger.java L57|GET|/me/ledger|5|
|BakiLedger.java L64|GET|/users/{id}/ledger|5|
|BakiLedger.java L96|GET|/khata/tracker|5|
|BakiLedger.java L101|GET|/khata/tracker/export.csv|5|
|BakiPayments.java L53|POST|/payments|12|
|BakiPayments.java L61|POST|/payments/{id}/reverse|12|
|BakiPayments.java L150|POST|/reminders/{userId}|12|
|CategoryDefaults.java|?|Data access|1|
|JwtAuthenticationFilter.java|?|Data access|1|
|AccountDeletionService.java|?|Data access|2|
|AccountPurger.java|?|Data access|3|
|AdminUserService.java|?|Data access|8|
|SuperAdminSeeder.java|?|Data access|5|
|AiMessageRetentionJob.java|?|Data access|1|
|AiService.java|?|Data access|3|
|InsightService.java|?|Data access|7|
|RuleBasedAiProvider.java|?|Data access|1|
|AuditService.java|?|Data access|2|
|CurrentUserResolver.java|?|Data access|1|
|GoogleAuthService.java|?|Data access|2|
|OtpService.java|?|Data access|9|
|PasswordAuthService.java|?|Data access|20|
|BudgetService.java|?|Data access|9|
|CategoryService.java|?|Data access|5|
|CollectionAdmin.java|?|Data access|5|
|CollectionQueries.java|?|Data access|5|
|DailyCollectionService.java|?|Data access|7|
|DailyIncomeService.java|?|Data access|1|
|DashboardService.java|?|Data access|7|
|GoalService.java|?|Data access|6|
|GroupService.java|?|Data access|13|
|AnalyticsService.java|?|Data access|5|
|LedgerService.java|?|Data access|1|
|LedgerWriter.java|?|Data access|8|
|NotificationRuleService.java|?|Data access|1|
|NotificationService.java|?|Data access|14|
|PayeeService.java|?|Data access|3|
|ProfileService.java|?|Data access|3|
|PushNotificationService.java|?|Data access|1|
|DailyReminderJob.java|?|Data access|1|
|SyncService.java|?|Data access|18|
|TransactionQueryService.java|?|Data access|5|
|TransactionService.java|?|Data access|15|
|UserReminderService.java|?|Data access|2|
|AiMessageRepository.java|?|Data access|1|
|CapturedPaymentRepository.java|?|Data access|2|
|CategoryRepository.java|?|Data access|1|
|DailyCollectionRepository.java|?|Data access|2|
|GoalRepository.java|?|Data access|1|
|LedgerCounterRepository.java|?|Data access|1|
|LedgerEntryRepository.java|?|Data access|6|
|NotificationRepository.java|?|Data access|3|
|TransactionRepository.java|?|Data access|20|
|HomeSummary.java L32|GET|/api/home/summary|3|
|KhataController.java L50|POST|/|15|
|KhataController.java L94|GET|/|15|
|KhataController.java L101|GET|/summary|15|
|KhataController.java L112|GET|/export.csv|15|
|KhataController.java L138|GET|/{id}/history|15|
|KhataController.java L144|PUT|/{id}|15|
|KhataController.java L149|DELETE|/{id}|15|
|KhataController.java L153|POST|/{id}/restore|15|
|PersonalController.java L31|GET|/summary|0|
|PersonalController.java L33|GET|/friends|0|
|PersonalController.java L35|GET|/friends/{id}|0|
|PersonalController.java L37|POST|/friends|0|
|PersonalController.java L41|PUT|/friends/{id}|0|
|PersonalController.java L45|DELETE|/friends/{id}|0|
|PersonalController.java L47|POST|/friends/{id}/restore|0|
|PersonalController.java L49|GET|/transactions|0|
|PersonalController.java L53|GET|/friends/{id}/transactions|0|
|PersonalController.java L57|GET|/transactions/{id}|0|
|PersonalController.java L59|POST|/transactions|0|
|PersonalController.java L63|PUT|/transactions/{id}|0|
|PersonalController.java L67|DELETE|/transactions/{id}|0|
|PersonalController.java L69|POST|/preview|0|
|PersonalController.java L76|GET|/reports|0|
|PersonalController.java L80|GET|/export|0|
|PersonalLedger.java|?|Data access|19|
|ShopAccounts.java L49|POST|/auth/logout|11|
|ShopAccounts.java L56|POST|/users|11|
|ShopAccounts.java L103|POST|/users/{id}/{action:reset-password|disable|enable}|11|
|ShopAccounts.java L116|GET|/users/{id}/audit|11|
|ShopAccounts.java L122|GET|{/users|11|
|ShopAccounts.java L153|GET|/admin/overview|11|
|ShopAccounts.java L184|GET|/users/{id}|11|
|ShopAccounts.java L194|GET|/users/{id}/khata|11|
|ShopAccounts.java L203|GET|/users/{id}/dashboard|11|
|ShopAccounts.java L210|GET|/me/dashboard|11|
|ShopAccounts.java L247|GET|/admin/admins/{id}/dashboard|11|
