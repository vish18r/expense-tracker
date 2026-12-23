# Mobile UI review and phone checks

DONE refers to the code change in that row. Native visual inspection, system notifications on a device and FPS measurement are pending. The gallery renders representative mock layouts with shared UI components. It does not execute each complete screen with a mock server.

| Screen | Route | Change | Code |
|---|---|---|---|
| Expense Tracker | `(tabs)/home` | Centered title, badge from local inbox, tab and floating button clearance | DONE |
| Insights | `(tabs)/dashboard` | Responsive bottom clearance and chart transforms | DONE |
| Profile | `(tabs)/profile` | Grouped account sections, shared rows, bottom clearance and confirmed logout | DONE |
| Splash | `index` | Launch animation timing and vertical safe areas | DONE |
| Log in | `login` | Motion-aware transition | DONE |
| Sign up | `signup` | Safe horizontal insets, bottom clearance, top clearance, keyboard avoidance, inset-aware dialog | DONE |
| Reset password | `forgot` | Safe horizontal insets, bottom clearance, top clearance, keyboard avoidance | DONE |
| Verification | `verify` | Safe horizontal insets, bottom clearance, top clearance, keyboard avoidance | DONE |
| Welcome | `onboarding` | Safe horizontal insets | DONE |
| Permissions | `permissions` | Safe horizontal insets | DONE |
| Restore | `restore` | Safe horizontal insets, bottom clearance, top clearance | DONE |
| Change password | `set-password` | Confirmed logout | DONE |
| Success | `success` | Safe horizontal insets | DONE |
| Add or edit | `add` | Safe horizontal insets, standard header, keyboard avoidance | DONE |
| Transactions | `transactions` | Safe horizontal insets, bottom clearance, standard header | DONE |
| Transaction details | `transaction-details` | Safe horizontal insets, bottom clearance, standard header | DONE |
| Categories | `categories` | Safe horizontal insets, bottom clearance, keyboard avoidance, inset-aware dialog | DONE |
| Notifications | `notifications` | Read and dismiss queue, per-thread grouping, badge and target navigation | DONE |
| Munshi | `ai-chat` | Read on focus, message positioning, fallback insight text | DONE |
| Daily collection | `daily-collection` | Safe horizontal insets, standard header, keyboard avoidance, inset-aware dialog | DONE |
| Collections | `daily-collection-all` | Safe horizontal insets, bottom clearance, standard header | DONE |
| Daily income | `daily-income` | Safe horizontal insets, standard header, keyboard avoidance | DONE |
| Baki tracker | `baki-tracker` | Safe horizontal insets, shop header, keyboard avoidance | DONE |
| User management | `users` | Safe horizontal insets, shop header, keyboard avoidance | DONE |
| User dashboard | `users/[id]` | Safe horizontal insets, keyboard avoidance | DONE |
| Admin dashboard | `admins/[id]` | Safe horizontal insets | DONE |
| Khata book | `khata` | Member inbox, shared logout, shop sheets | DONE |
| Shop profile | `shop-profile` | Shared logout and shop page header | DONE |
| Shop dashboard | `shop-dashboard` | Reuses the wrapped Khata route | DONE |
| Admin | `admin` | Safe horizontal insets, bottom clearance, admin header | DONE |
| Activity | `admin-audit` | Safe horizontal insets, bottom clearance, admin header | DONE |
| Daily collection | `admin-daily` | Safe horizontal insets, bottom clearance, admin header, keyboard avoidance | DONE |
| Income | `admin-income` | Safe horizontal insets, bottom clearance, admin header, keyboard avoidance | DONE |
| Ledger | `admin-ledger` | Safe horizontal insets, bottom clearance, admin header, keyboard avoidance, inset-aware dialog | DONE |
| Summary | `admin-summary` | Safe horizontal insets, bottom clearance, admin header | DONE |
| Users | `admin-users` | Safe horizontal insets, bottom clearance, admin header, keyboard avoidance, inset-aware dialog | DONE |
| Budget planner | `budget-planner` | Safe horizontal insets, bottom clearance, top clearance, standard header, keyboard avoidance, inset-aware dialog | DONE |
| Savings goals | `savings-goals` | Safe horizontal insets, standard header, keyboard avoidance, inset-aware dialog | DONE |
| Settings | `settings` | Profile section shortcuts and seven taps on version in development | DONE |
| Search | `search` | Safe horizontal insets | DONE |
| Scan receipt | `scan-receipt` | Safe horizontal insets | DONE |
| Capture health | `capture-health` | Safe horizontal insets, standard header | DONE |
| Capture diagnostics | `capture-debug` | Safe horizontal insets, standard header | DONE |
| Import notifications | `import-notifications` | Safe horizontal insets, bottom clearance | DONE |
| Import messages | `import-sms` | Safe horizontal insets, bottom clearance | DONE |
| Delete account | `delete-account` | Safe horizontal insets, bottom clearance, keyboard avoidance | DONE |
| Design preview | `design-preview` | Mock gallery, two widths, palette and text size switches | DONE |

## Shared surfaces

| Surface | Change | Code |
|---|---|---|
| Drawer | Confirmed logout, motion preference, capped entrance delay | DONE |
| Tabs | Motion-aware transitions and content clearance on tab pages | DONE |
| Account menu | Shared confirmation and exit sequence | DONE |
| Shop sheets | Safe overlay, scrolling, keyboard avoidance and drag handle | DONE |
| Modal overlay | Gesture root and safe insets | DONE |
| Offline error banner | Motion preference and shared exit | DONE |
| Skeleton and refresh | Shared timing and animation cleanup | DONE |
| Messages, payees, Google states, toasts, dialogs and empty states | Check these within their parent screens and gallery examples | Phone review pending |

## Automated checks

- Backend integration suite covers user isolation and repeated notification mutations.
- Mobile tests cover queued changes across a simulated restart, system tap routing, thread grouping, logout order, all three roles and the route inventory.
- Render checks use React Native Web markup with mocked native modules. They exercise the Home header, Profile row, notification card and gallery examples. They cannot detect every clipped pixel or verify Android gestures.

## Phone checklist

1. Tap a Munshi group, then a normal alert and a system notification. Check the destination, read styling, bell count and notification tray. Return to the inbox.
2. Mark all read. Swipe to dismiss. Repeat offline, reconnect, reopen and verify server state on a second installation after synchronization.
3. For each role, log out from each available menu or profile. Confirm the dialog and press Android Back at login. Check that the previous account stays inaccessible and the theme remains.
4. In a development build, open Settings → About and tap the version seven times. Select each mock example at 360 and 412 with both themes and large text.
5. Repeat on real screens with long names and large amounts. Open the keyboard on each form. Check scrolling, drawer, tab bar, overlays, empty and error states, sheet drag and reduced motion.
6. Profile Home, Insights, Add and Notifications on a low-end Android device. Verify the requested rate above 55 FPS during scrolling and transitions.
