# MoneyLife theme verification

## Scope and findings

The pre-edit inventory covers 48 screen modules, 2 layouts and 75 shared UI modules under mobile/src. All 125 were audited. Symbols include nested components and helpers. Counts use files so a helper is never counted as a separate screen. The wider source scan covered 233 non-test TypeScript modules.

This pass changed 7 screens, 1 tab layout and 15 shared modules directly. Their rows say Fixed. Other rows say Verified for source review only. The central-theme column includes inherited styles, wrappers and modules that delegate all rendering. The issue column records direct corrections in this pass. Original preservation means no intended change to the Original branch, supported by palette tests. Functional testing of each individual screen is pending. No regression surfaced in automated tests.

- Design Preview could display a fixed palette. Gallery, tabs, sheets, shop reports, personal cards and balance cards now follow the active palette or use matching borders.
- Notification badges, destructive actions, disabled labels, quick entry, transaction actions and input focus used unsuitable foreground, fill or border choices. Shared text inputs now use themed keyboard, cursor, selection and placeholder colors on black themes.
- The scan found no remaining prohibited raw color literals in the checked UI. Several defects came from using the wrong token. Category artwork retains semantic colors. Printable documents remain light. Native startup imagery and OS-controlled alerts, permission prompts and notification text are outside the React theme provider.
- Additional changed files under mobile/src are theme.ts, theme.contrast.test.ts and sessionInbox.test.ts. The table lists every directly edited TSX file. Existing worktree changes outside this pass are excluded.

## Checks

TypeScript passed. All 247 tests passed. Android Expo export succeeded in mobile/dist/theme-audit-9aaf94db. Source guards, Original light and dark baselines, contrast pairs, motion and switching were tested. Web-rendered fixtures used 360 and 412 widths and scales 1, 1.5 and 2. These do not exercise complete live screens.

Android emulator at 1080 ? 2400. Settings was exercised with all main options. Pixel samples include swatches and cannot prove every transition settled or every control changed. Separate header and accessibility checks confirmed Original dark (#0A111B) and Midnight Slate (#000000). The starting selection was restored. After backgrounding and launching again a black frame was observed before Home returned with #121212 cards, #000000 background, #1C1C1C secondary surfaces and the expected Midnight Slate border. Chat and Home were sampled. Flash-free startup and timing remain unverified.

Admin, Super Admin and General User routes received source review. No separate authenticated role runs or role switches were performed. Pending on devices are the full cross-screen matrix including authentication, offline and slow connections, process restart, rapid switching, all dialogs, financial charts, dynamic logo details, accessibility sizes, physical phones and iOS. No account or transaction changes were made.

## Theme results

|Theme|Accent|Automated palette checks|Android Settings|
|---|---|---|---|
|Original Theme (Default)|Original|Pass|Selected and header checked|
|Deep Ocean|#60A5FA|Pass|Picker tapped and colors sampled|
|Midnight Lavender|#B7A1F6|Pass|Picker tapped and colors sampled|
|Midnight Slate|#818CF8|Pass|Selected and header checked|
|Nordic Steel|#99B9CC|Pass|Picker tapped and colors sampled|
|Smoky Lavender|#D1B3DC|Pass|Picker tapped and colors sampled|
|Warm Mocha|#FDBA74|Pass|Picker tapped and colors sampled|
|Forest & Olive|#A9C78E|Pass|Picker tapped and colors sampled|
|Burgundy Rose|#E699AF|Pass|Picker tapped and colors sampled|
|Royal Blue|#88A9FF|Pass|Picker tapped and colors sampled|
|Forest Mist|#34D399|Pass|Picker tapped and colors sampled|
|Ocean Breeze|#73D4DE|Pass|Picker tapped and colors sampled|
|Royal Purple|#A78BFA|Pass|Picker tapped and colors sampled|
|Midnight Black & Pastel Purple|#B8ACFA|Pass|Picker tapped and colors sampled|
|Lavender White|#C4B5FD|Pass|Picker tapped and colors sampled|
|Titanium Silver|#D1D5DB|Pass|Picker tapped and colors sampled|
|Champagne Gold|#D4AF37|Pass|Picker tapped and colors sampled|
|Arctic White|#C5DEFA|Pass|Picker tapped and colors sampled|
|Carbon & Lime|#C4D98D|Pass|Picker tapped and colors sampled|
|Dusty Rose|#F9A8D4|Pass|Picker tapped and colors sampled|
|Sage Garden|#A1C9A6|Pass|Extended option, pending|
|Coral Sunset|#F5A18B|Pass|Extended option, pending|
|Sky Blue|#8BD3FB|Pass|Extended option, pending|
|Plum Velvet|#D99DE3|Pass|Extended option, pending|
|Honey Amber|#E5C76B|Pass|Extended option, pending|
|Teal Lagoon|#65CFC2|Pass|Extended option, pending|
|Slate Mint|#9CDCCF|Pass|Extended option, pending|
|Crimson Night|#F090A3|Pass|Extended option, pending|
|Indigo Dusk|#A4AEFF|Pass|Extended option, pending|
|Olive Grove|#BEC590|Pass|Extended option, pending|

## Source checklist

|Source|Symbols|Status|Old color issue|Central theme|All 20 visually verified|Original preserved|Regression|
|---|---|---|---|---|---|---|---|
|src/app/(tabs)/_layout.tsx|TabsLayout|Fixed|Yes|Yes|No|Yes|Pending|
|src/app/(tabs)/dashboard.tsx|InsightsScreenInner, InsightsScreen|Verified|No|Yes|No|Yes|Pending|
|src/app/(tabs)/home.tsx|HomeScreen, QuickLink|Verified|No|Yes|No|Yes|Pending|
|src/app/(tabs)/profile.tsx|Row, ProfileScreen|Verified|No|Yes|No|Yes|Pending|
|src/app/_layout.tsx|RootLayout, ThemedRoot|Verified|No|Yes|No|Yes|Pending|
|src/app/add.tsx|AddScreen|Verified|No|Yes|No|Yes|Pending|
|src/app/admin-audit.tsx|Row, AdminAuditScreen|Verified|No|Yes|No|Yes|Pending|
|src/app/admin-daily.tsx|AdminReport|Verified|No|Yes|No|Yes|Pending|
|src/app/admin-income.tsx|AdminReport|Verified|No|Yes|No|Yes|Pending|
|src/app/admin-ledger.tsx|Row, AdminLedgerScreen, ReverseDialog, Stat|Verified|No|Yes|No|Yes|Pending|
|src/app/admin-summary.tsx|AdminSummaryScreen, Mini|Verified|No|Yes|No|Yes|Pending|
|src/app/admin-users.tsx|UserRow, EditDialog, ActionButton, FormModal, SubmitButton, AdminUsersScreen, Directory, AddStaffDialog, ResetDialog, DeleteDialog|Fixed|Yes|Yes|No|Yes|Pending|
|src/app/admin.tsx|AdminHub|Verified|No|Yes|No|Yes|Pending|
|src/app/admins/[id].tsx||Verified|No|Yes|No|Yes|Pending|
|src/app/ai-chat.tsx|AiChatScreen|Verified|No|Yes|No|Yes|Pending|
|src/app/baki-tracker.tsx|ProgressBar, Tracker|Verified|No|Yes|No|Yes|Pending|
|src/app/budget-planner.tsx|BudgetPlannerScreen|Verified|No|Yes|No|Yes|Pending|
|src/app/capture-debug.tsx|CaptureDebugScreen|Verified|No|Yes|No|Yes|Pending|
|src/app/capture-health.tsx|Row, CaptureHealthScreen|Verified|No|Yes|No|Yes|Pending|
|src/app/categories.tsx|IconPicker, CategoriesScreenInner, CategoriesScreen|Verified|No|Yes|No|Yes|Pending|
|src/app/daily-collection-all.tsx|DailyCollectionAllScreen|Verified|No|Yes|No|Yes|Pending|
|src/app/daily-collection.tsx|Row, StatCard, CloudLabel, DailyCollectionScreen|Verified|No|Yes|No|Yes|Pending|
|src/app/daily-income.tsx|DailyIncome|Verified|No|Yes|No|Yes|Pending|
|src/app/delete-account.tsx|DeleteAccountScreen|Fixed|Yes|Yes|No|Yes|Pending|
|src/app/design-preview.tsx|DesignPreview, PaletteSamples, Sample, Row|Fixed|Yes|Yes|No|Yes|Pending|
|src/app/forgot.tsx|ForgotPasswordScreen|Verified|No|Yes|No|Yes|Pending|
|src/app/import-notifications.tsx|ImportNotificationsScreen|Verified|No|Yes|No|Yes|Pending|
|src/app/import-sms.tsx|ImportSmsScreenInner, ImportSmsScreen|Verified|No|Yes|No|Yes|Pending|
|src/app/index.tsx|LaunchGate|Verified|No|Yes|No|Yes|Pending|
|src/app/khata.tsx|Khata, Book|Verified|No|Yes|No|Yes|Pending|
|src/app/login.tsx|LoginScreen|Verified|No|Yes|No|Yes|Pending|
|src/app/notifications.tsx|NotificationsScreen, Card|Fixed|Yes|Yes|No|Yes|Pending|
|src/app/onboarding.tsx|Dot, OnboardingScreen|Verified|No|Yes|No|Yes|Pending|
|src/app/permissions.tsx|PermissionsScreen|Verified|No|Yes|No|Yes|Pending|
|src/app/personal-transactions.tsx|PersonalScreen, SavingsCard, Book|Verified|No|Yes|No|Yes|Pending|
|src/app/restore.tsx|RestoreScreen|Verified|No|Yes|No|Yes|Pending|
|src/app/savings-goals.tsx|Ring, SavingsGoalsScreen|Verified|No|Yes|No|Yes|Pending|
|src/app/scan-receipt.tsx|Brackets, ScanReceiptScreen|Verified|No|Yes|No|Yes|Pending|
|src/app/search.tsx|LegacySearch|Verified|No|Yes|No|Yes|Pending|
|src/app/set-password.tsx|SetPasswordScreen, Rule|Verified|No|Yes|No|Yes|Pending|
|src/app/settings.tsx|AppearanceSwatch, SettingsScreenInner, SettingsScreen|Fixed|Yes|Yes|No|Yes|Pending|
|src/app/shop-dashboard.tsx||Verified|No|Yes|No|Yes|Pending|
|src/app/shop-profile.tsx|ShopProfile|Verified|No|Yes|No|Yes|Pending|
|src/app/signup.tsx|SignupScreen|Verified|No|Yes|No|Yes|Pending|
|src/app/success.tsx|SuccessScreen, Row|Fixed|Yes|Yes|No|Yes|Pending|
|src/app/transaction-details.tsx|TransactionDetailsScreen, DetailRow|Fixed|Yes|Yes|No|Yes|Pending|
|src/app/transactions.tsx|SwipeRow, TransactionsScreen|Verified|No|Yes|No|Yes|Pending|
|src/app/users/[id].tsx|UserDashboard|Verified|No|Yes|No|Yes|Pending|
|src/app/users.tsx|ActionBox, Users, UserList|Verified|No|Yes|No|Yes|Pending|
|src/app/verify.tsx|VerifyScreen|Verified|No|Yes|No|Yes|Pending|
|src/components/add/Confetti.tsx|Piece, Confetti|Verified|No|Yes|No|Yes|Pending|
|src/components/admin/AdminScreen.tsx|AdminScreen, ErrorNote|Verified|No|Yes|No|Yes|Pending|
|src/components/admin/MustChangeGate.tsx|MustChangeGate|Verified|No|Yes|No|Yes|Pending|
|src/components/AppHeader.tsx|AppHeaderTitle, AppHeaderLeft, AppHeaderRight|Fixed|Yes|Yes|No|Yes|Pending|
|src/components/AppLockGate.tsx|AppLockGate|Verified|No|Yes|No|Yes|Pending|
|src/components/AuthHeaderBand.tsx|AuthHeaderBand|Verified|No|Yes|No|Yes|Pending|
|src/components/Baki.tsx|Status, BalanceCard, RecordSheet, BakiPanel, BakiNotices|Verified|No|Yes|No|Yes|Pending|
|src/components/Button.tsx|Button|Fixed|Yes|Yes|No|Yes|Pending|
|src/components/chat/Bubble.tsx|TypedText, Chips, Bubble|Verified|No|Yes|No|Yes|Pending|
|src/components/chat/ReplyCards.tsx|CategoryRows, ComparisonRows, ReplyCards|Verified|No|Yes|No|Yes|Pending|
|src/components/chat/ThinkingDots.tsx|Dot, ThinkingDots|Verified|No|Yes|No|Yes|Pending|
|src/components/Checkbox.tsx|Checkbox|Verified|No|Yes|No|Yes|Pending|
|src/components/FadeSlideIn.tsx|FadeSlideIn|Verified|No|Yes|No|Yes|Pending|
|src/components/HamburgerButton.tsx|HamburgerButton|Verified|No|Yes|No|Yes|Pending|
|src/components/home/AccountMenu.tsx|AccountMenu|Verified|No|Yes|No|Yes|Pending|
|src/components/home/BalanceCard.tsx|BalanceCard, Tile, Shimmer|Fixed|Yes|Yes|No|Yes|Pending|
|src/components/home/BudgetCard.tsx|BudgetCard|Verified|No|Yes|No|Yes|Pending|
|src/components/home/CollectionCard.tsx|CollectionCard|Verified|No|Yes|No|Yes|Pending|
|src/components/home/HomeHeader.tsx|HomeHeader|Fixed|Yes|Yes|No|Yes|Pending|
|src/components/home/ProgressRow.tsx|Metric, ProgressRow|Verified|No|Yes|No|Yes|Pending|
|src/components/home/TxRow.tsx|TxRow|Verified|No|Yes|No|Yes|Pending|
|src/components/home/WeekSpendCard.tsx|Bar, WeekSpendCard|Verified|No|Yes|No|Yes|Pending|
|src/components/IncomeSheet.tsx|IncomeSheet|Verified|No|Yes|No|Yes|Pending|
|src/components/IncomeSources.tsx|IncomeSources|Verified|No|Yes|No|Yes|Pending|
|src/components/insights/CategoryBar.tsx|CategoryBar|Verified|No|Yes|No|Yes|Pending|
|src/components/insights/DonutChart.tsx|DonutChart|Verified|No|Yes|No|Yes|Pending|
|src/components/insights/GroupedBarChart.tsx|Bar, GroupedBarChart|Verified|No|Yes|No|Yes|Pending|
|src/components/insights/LineChart.tsx|AnimatedPath, LineChart|Verified|No|Yes|No|Yes|Pending|
|src/components/insights/RangeChips.tsx|RangeChips|Verified|No|Yes|No|Yes|Pending|
|src/components/insights/SegmentedControl.tsx|SegmentedControl|Verified|No|Yes|No|Yes|Pending|
|src/components/LogoutConfirmHost.tsx|LogoutConfirmHost|Verified|No|Yes|No|Yes|Pending|
|src/components/MemberBook.tsx|MemberBook, ChangePassword|Verified|No|Yes|No|Yes|Pending|
|src/components/OfflineBanner.tsx|OfflineBanner|Verified|No|Yes|No|Yes|Pending|
|src/components/PasswordField.tsx|PasswordField|Verified|No|Yes|No|Yes|Pending|
|src/components/PermissionsHost.tsx|PermissionsHost|Verified|No|Yes|No|Yes|Pending|
|src/components/PersonalCards.tsx|Action, Quick, LoanSummary, FriendCard, TransferCard|Fixed|Yes|Yes|No|Yes|Pending|
|src/components/PersonalForm.tsx|Field, DateField, PersonalForm|Fixed|Yes|Yes|No|Yes|Pending|
|src/components/PersonalNoticeHost.tsx|PersonalNoticeHost|Verified|No|Yes|No|Yes|Pending|
|src/components/PhoneField.tsx|PhoneField|Verified|No|Yes|No|Yes|Pending|
|src/components/PrimaryButton.tsx|PrimaryButton|Verified|No|Yes|No|Yes|Pending|
|src/components/QuickEntryBar.tsx|QuickEntryBar|Fixed|Yes|Yes|No|Yes|Pending|
|src/components/RefreshStatus.tsx|RefreshStatus|Verified|No|Yes|No|Yes|Pending|
|src/components/ReminderBanner.tsx|ReminderBanner|Verified|No|Yes|No|Yes|Pending|
|src/components/RenamePayeeHost.tsx|RenamePayeeHost|Verified|No|Yes|No|Yes|Pending|
|src/components/RoleGuard.tsx|RoleGuard|Verified|No|Yes|No|Yes|Pending|
|src/components/SearchBar.tsx|Highlight, SearchBar|Fixed|Yes|Yes|No|Yes|Pending|
|src/components/SearchResults.tsx|SearchResults|Verified|No|Yes|No|Yes|Pending|
|src/components/ShopReport.tsx|Report, Months|Fixed|Yes|Yes|No|Yes|Pending|
|src/components/ShopUI.tsx|Label, Page, Card, Field, Link, Sheet, BarFill, Bars|Fixed|Yes|Yes|No|Yes|Pending|
|src/components/SideMenu.tsx|SideMenu|Verified|No|Yes|No|Yes|Pending|
|src/components/SideMenuHost.tsx|SideMenuHost|Verified|No|Yes|No|Yes|Pending|
|src/components/SyncStatusLabel.tsx|SyncStatusLabel|Verified|No|Yes|No|Yes|Pending|
|src/components/TextField.tsx|AnimatedInput, TextField|Verified|No|Yes|No|Yes|Pending|
|src/components/ViewedDashboard.tsx|Blocked, Waiting, Header, Summary, AdminDashboard, ShopView|Verified|No|Yes|No|Yes|Pending|
|src/theme/FontContext.tsx|FontLoadedContext|Verified|No|Yes|No|Yes|Pending|
|src/themeMode.tsx|ThemeCtx, ThemeProvider, PreviewTheme|Fixed|Yes|Yes|No|Yes|Pending|
|src/ui/AnimatedNumber.tsx|AnimatedNumber|Verified|No|Yes|No|Yes|Pending|
|src/ui/AppSwitch.tsx|AppSwitch|Verified|No|Yes|No|Yes|Pending|
|src/ui/AppText.tsx|Parent, AppText, AppTextInput, AnimatedAppText|Fixed|Yes|Yes|No|Yes|Pending|
|src/ui/BrandRefresh.tsx|BrandRefresh|Verified|No|Yes|No|Yes|Pending|
|src/ui/CategoryGlyph.tsx|CategoryGlyph|Verified|No|Yes|No|Yes|Pending|
|src/ui/Chip.tsx|Chip|Verified|No|Yes|No|Yes|Pending|
|src/ui/FreshHighlight.tsx|FreshHighlight|Verified|No|Yes|No|Yes|Pending|
|src/ui/Gallery.tsx|Fixture, Gallery|Fixed|Yes|Yes|No|Yes|Pending|
|src/ui/kit.tsx|Card, SectionTitle, Amount, EmptyState, Screen, ListRow, Sheet|Fixed|Yes|Yes|No|Yes|Pending|
|src/ui/Logo.tsx|CoinMark, LogoHorizontal|Verified|No|Yes|No|Yes|Pending|
|src/ui/Overlay.tsx|Overlay|Verified|No|Yes|No|Yes|Pending|
|src/ui/PressableScale.tsx|AnimatedPressable, PressableScale|Verified|No|Yes|No|Yes|Pending|
|src/ui/RollingAmount.tsx|RollingAmount, Digit|Verified|No|Yes|No|Yes|Pending|
|src/ui/Screen.tsx|PreviewSize, ScreenEnter, Screen, ScreenHeader, HeaderTitle|Verified|No|Yes|No|Yes|Pending|
|src/ui/SelectionRing.tsx|SelectionRing|Verified|No|Yes|No|Yes|Pending|
|src/ui/sheetDrag.tsx|SheetHandle|Verified|No|Yes|No|Yes|Pending|
|src/ui/Skeleton.tsx|Skeleton|Verified|No|Yes|No|Yes|Pending|
|src/ui/Stagger.tsx|Stagger|Verified|No|Yes|No|Yes|Pending|
|src/ui/TabBar.tsx|TabBar, AiFab|Fixed|Yes|Yes|No|Yes|Pending|
