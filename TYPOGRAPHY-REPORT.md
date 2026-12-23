# Serif typography migration

All 47 route files were checked. DONE means the route uses the new text layer directly or through its shared components. Counts refer to JSX sites in the route itself. The shared component inventory follows.

## Route coverage

| Screen | Route | Text | Inputs | Animated text | Code |
|---|---|---:|---:|---:|---|
| Expense Tracker | `(tabs)/home` | 7 | 0 | 0 | DONE |
| Insights | `(tabs)/dashboard` | 10 | 0 | 0 | DONE |
| Profile | `(tabs)/profile` | 16 | 1 | 0 | DONE |
| Splash | `index` | 0 | 0 | 1 | DONE |
| Log in | `login` | 10 | 0 | 0 | DONE |
| Sign up | `signup` | 13 | 1 | 0 | DONE |
| Reset password | `forgot` | 4 | 0 | 0 | DONE |
| Verification | `verify` | 4 | 1 | 0 | DONE |
| Welcome | `onboarding` | 4 | 0 | 0 | DONE |
| Permissions | `permissions` | 5 | 0 | 0 | DONE |
| Restore | `restore` | 3 | 0 | 0 | DONE |
| Change password | `set-password` | 5 | 0 | 0 | DONE |
| Success | `success` | 9 | 0 | 0 | DONE |
| Add or edit | `add` | 15 | 3 | 0 | DONE |
| Transactions | `transactions` | 7 | 0 | 0 | DONE |
| Transaction details | `transaction-details` | 9 | 0 | 0 | DONE |
| Categories | `categories` | 6 | 2 | 0 | DONE |
| Notifications | `notifications` | 7 | 0 | 0 | DONE |
| Munshi | `ai-chat` | 3 | 1 | 0 | DONE |
| Daily collection | `daily-collection` | 43 | 0 | 0 | DONE |
| Collections | `daily-collection-all` | 7 | 0 | 0 | DONE |
| Daily income | `daily-income` | 22 | 0 | 0 | DONE |
| Baki tracker | `baki-tracker` | 0 | 0 | 0 | DONE via shared UI |
| User management | `users` | 0 | 0 | 0 | DONE via shared UI |
| User dashboard | `users/[id]` | 0 | 0 | 0 | DONE via shared UI |
| Admin dashboard | `admins/[id]` | 0 | 0 | 0 | DONE via shared UI |
| Khata book | `khata` | 0 | 0 | 0 | DONE via shared UI |
| Shop profile | `shop-profile` | 0 | 0 | 0 | DONE via shared UI |
| Shop dashboard | `shop-dashboard` | 0 | 0 | 0 | DONE via shared UI |
| Admin | `admin` | 2 | 0 | 0 | DONE |
| Activity | `admin-audit` | 4 | 0 | 0 | DONE |
| Daily collection | `admin-daily` | 0 | 0 | 0 | DONE via shared UI |
| Income | `admin-income` | 0 | 0 | 0 | DONE via shared UI |
| Ledger | `admin-ledger` | 19 | 3 | 0 | DONE |
| Summary | `admin-summary` | 14 | 0 | 0 | DONE |
| Users | `admin-users` | 14 | 0 | 0 | DONE |
| Budget planner | `budget-planner` | 22 | 2 | 0 | DONE |
| Savings goals | `savings-goals` | 32 | 4 | 0 | DONE |
| Settings | `settings` | 19 | 1 | 0 | DONE |
| Search | `search` | 0 | 0 | 0 | DONE via shared UI |
| Scan receipt | `scan-receipt` | 8 | 0 | 0 | DONE |
| Capture health | `capture-health` | 15 | 0 | 0 | DONE |
| Capture diagnostics | `capture-debug` | 10 | 0 | 0 | DONE |
| Import notifications | `import-notifications` | 8 | 0 | 0 | DONE |
| Import messages | `import-sms` | 5 | 0 | 0 | DONE |
| Delete account | `delete-account` | 8 | 0 | 0 | DONE |
| Design preview | `design-preview` | 21 | 0 | 0 | DONE |

## Shared UI

| File under mobile/src | Text | Inputs | Animated text |
|---|---:|---:|---:|
| `components/admin/AdminScreen.tsx` | 4 | 0 | 0 |
| `components/AppHeader.tsx` | 13 | 0 | 0 |
| `components/AppLockGate.tsx` | 1 | 0 | 0 |
| `components/Baki.tsx` | 2 | 0 | 0 |
| `components/Button.tsx` | 1 | 0 | 0 |
| `components/chat/Bubble.tsx` | 5 | 0 | 1 |
| `components/chat/ReplyCards.tsx` | 6 | 0 | 0 |
| `components/chat/ThinkingDots.tsx` | 1 | 0 | 0 |
| `components/Checkbox.tsx` | 2 | 0 | 0 |
| `components/home/AccountMenu.tsx` | 7 | 0 | 0 |
| `components/home/BalanceCard.tsx` | 5 | 0 | 0 |
| `components/home/BudgetCard.tsx` | 3 | 0 | 0 |
| `components/home/CollectionCard.tsx` | 3 | 0 | 0 |
| `components/home/HomeHeader.tsx` | 3 | 0 | 0 |
| `components/home/TxRow.tsx` | 3 | 0 | 0 |
| `components/home/WeekSpendCard.tsx` | 4 | 0 | 0 |
| `components/IncomeSheet.tsx` | 3 | 5 | 1 |
| `components/IncomeSources.tsx` | 7 | 1 | 0 |
| `components/insights/CategoryBar.tsx` | 2 | 0 | 0 |
| `components/insights/DonutChart.tsx` | 2 | 0 | 0 |
| `components/insights/GroupedBarChart.tsx` | 5 | 0 | 0 |
| `components/insights/LineChart.tsx` | 5 | 0 | 0 |
| `components/insights/SegmentedControl.tsx` | 1 | 0 | 0 |
| `components/MemberBook.tsx` | 3 | 0 | 0 |
| `components/OfflineBanner.tsx` | 1 | 0 | 0 |
| `components/PhoneField.tsx` | 5 | 1 | 0 |
| `components/QuickEntryBar.tsx` | 1 | 1 | 0 |
| `components/RefreshStatus.tsx` | 2 | 0 | 0 |
| `components/ReminderBanner.tsx` | 5 | 0 | 0 |
| `components/RenamePayeeHost.tsx` | 4 | 1 | 0 |
| `components/SearchBar.tsx` | 4 | 1 | 0 |
| `components/SearchResults.tsx` | 3 | 0 | 0 |
| `components/ShopReport.tsx` | 30 | 1 | 0 |
| `components/ShopUI.tsx` | 2 | 1 | 0 |
| `components/SideMenu.tsx` | 8 | 0 | 0 |
| `components/SyncStatusLabel.tsx` | 1 | 0 | 0 |
| `components/TextField.tsx` | 3 | 1 | 0 |
| `components/ViewedDashboard.tsx` | 2 | 0 | 0 |
| `ui/AnimatedNumber.tsx` | 1 | 0 | 0 |
| `ui/Chip.tsx` | 1 | 0 | 0 |
| `ui/Gallery.tsx` | 3 | 0 | 0 |
| `ui/kit.tsx` | 7 | 0 | 0 |
| `ui/RollingAmount.tsx` | 3 | 0 | 0 |
| `ui/Screen.tsx` | 1 | 0 | 0 |

## Build and preview

- The native Expo font plugin embeds four Tinos faces. Make a new native build to install these assets. An existing APK or Expo Go can fall back to system serif. The route tree waits for the native font registration check before hiding the splash.
- The Android export checks the JavaScript bundle. No native APK was built or installed. No system notification, native alert, keyboard, date picker, permission prompt or icon font was replaced.
- To switch fonts later, supply licensed files in `mobile/assets/fonts` named `TimesNewRoman-Regular.ttf`, `TimesNewRoman-Bold.ttf`, `TimesNewRoman-Italic.ttf` and `TimesNewRoman-BoldItalic.ttf`. Set FONT_SOURCE to custom in `mobile/src/typography.ts`, check the internal iOS PostScript names there, then rebuild the native app. No licensed files were copied.
- From backend run `.\Preview-Mail.ps1` to test and generate eight local examples in `target/mail-preview`. The HTML uses the mail reader's own serif fonts. Plain-text delivery remains unchanged.

## Verification limits

The font tables include ₹, numerals and punctuation. The Hindi sample नमस्ते भारत needs native fallback for त, न, भ, म, र, स, ा, े and ्. The app passes complete Unicode runs to native text rendering to preserve shaping.
The gallery checks use React Native Web render output with mocked native modules. They cover 57 mock layouts at 360 and 412 logical pixels, in both palettes, with 1×, 1.5× and 2× preview text. Home header, Profile row and Notifications card use the actual components. These checks cannot verify pixels, line breaks or glyph shaping on an Android device. The largest system size varies by device.

## Phone checklist

1. On a fresh native build, cold start and check the splash, login, signup, OTP, headings and placeholders. Look for a font flash.
2. Check Home, Insights, Add, Transactions, Munshi, Daily collection, Daily income, Khata book, Baki tracker, User management, Profile and Settings. Check the menu, tabs, forms, charts, badges, sheets and dialogs.
3. In a development build tap the version in Settings → About seven times. Compare the 360 and 412 previews. Check ₹1,25,000.50 and नमस्ते भारत for missing characters or broken marks.
4. Repeat in dark mode and with the largest system text size. Check long names, amount alignment and wrapping, especially with the keyboard open.
5. Trigger an OTP and a reminder using a test account. Check the received HTML in a mail reader and verify the plain-text alternative.
