# Expense Tracker: APK Test Checklist

Mark each step **Pass** or **Fail** (put an `x` in the box). Items marked **Not built yet** or **Not confirmed** have no code to test or could not be confirmed from the code; do not fail the build for them, but record what you see.

## Before you start

- [ ] **Fresh test account.** Sign up a new account just for testing (for example `tester+apk1@example.com`). Do not reuse a real account.
- [ ] **Test phone.** A real phone running **Android 10 or newer**. Note the model and Android version in every bug report.
- [ ] **Backend URL.** The app talks to `https://expense-tracker-backend-7wvj.onrender.com`. The server is on a free plan and may take about a minute to wake up on the first request, so open the URL in a browser first and wait for it to answer.
- [ ] **Test data only.** Use made-up amounts, payees and notes. No real bank names, account numbers, card numbers, phone numbers or personal details, including in receipts you photograph and in test notifications.
- [ ] **Two APKs ready.** The previous version (for the Install section) and the new one.
- [ ] **Permissions.** Be ready to allow Camera, Notifications and (for payment capture) Notification access when asked.

## 1. Install

| # | Action | Expected result | Pass | Fail |
|---|--------|-----------------|------|------|
| 1.1 | With the previous version installed and some entries saved, install the new APK over it (do not uninstall). | Install finishes with "Update", not a fresh install. App name and new icon show on the launcher. | ☐ | ☐ |
| 1.2 | Open the app after the update. | App opens without a crash. You are still logged in, or land on Login with your account working. | ☐ | ☐ |
| 1.3 | Open Home and Transactions. | All entries from before the update are still there, with the same amounts and dates. | ☐ | ☐ |
| 1.4 | Check Profile and Settings. | Settings (reminder, app lock switch, profile name) are unchanged. | ☐ | ☐ |

## 2. Splash and onboarding

| # | Action | Expected result | Pass | Fail |
|---|--------|-----------------|------|------|
| 2.1 | Clear app data (or fresh install) and launch. | Dark splash screen with the logo animation, then onboarding. No white flash. | ☐ | ☐ |
| 2.2 | Look at the onboarding pager and swipe through the slides. | Slides change smoothly. | ☐ | ☐ |
| 2.3 | Watch the dots at the bottom while swiping. | Animated dots: the active dot stretches and the others shrink. | ☐ | ☐ |
| 2.4 | Tap **Skip** on the first slide. | Goes to Login/Sign-up. Onboarding does not show again on the next launch. | ☐ | ☐ |
| 2.5 | Reset app data, go to the last slide and tap **Get Started**. | Goes to Sign-up. | ☐ | ☐ |
| 2.6 | Reset app data and tap **I already have an account**. | Goes to Login. | ☐ | ☐ |

## 3. Login and sign-up

| # | Action | Expected result | Pass | Fail |
|---|--------|-----------------|------|------|
| 3.1 | Open Login and Sign-up. | The logo shows in the header band on both screens. | ☐ | ☐ |
| 3.2 | On Login, leave fields empty (or enter a bad email) and try to submit. | The Sign In button stays disabled or a clear validation message shows. | ☐ | ☐ |
| 3.3 | On Sign-up, enter a bad email, a short password and mismatched passwords, one at a time. | Each case shows its own validation message. | ☐ | ☐ |
| 3.4 | Sign up with the fresh test account. | A **Verify** popup/screen appears asking for the code. | ☐ | ☐ |
| 3.5 | Enter a wrong code, then the right one. | Wrong code shows an error. Right code finishes sign-up. | ☐ | ☐ |
| 3.6 | Log in with the correct details and watch the button. | **Sign In** shows a loading state and cannot be tapped twice. | ☐ | ☐ |
| 3.7 | Log in with a wrong password. | Error message shows and the button returns to normal. | ☐ | ☐ |
| 3.8 | On Login after a successful password login once, tap the **fingerprint** button. | The system fingerprint prompt appears. Success opens the app. Cancel or failure shows a hint and stays on Login. | ☐ | ☐ |
| 3.9 | On a fresh install, tap the fingerprint button before any login. | Hint says to log in with your password once first. | ☐ | ☐ |
| 3.10 | Look at the Google button. | Shows "Google (coming soon)", looks disabled and does nothing when tapped. | ☐ | ☐ |

## 4. Home

| # | Action | Expected result | Pass | Fail |
|---|--------|-----------------|------|------|
| 4.1 | Open Home. | The header shows the logo and a bell. | ☐ | ☐ |
| 4.2 | Have at least one unread notification. | The bell shows an unread dot. Opening Notifications clears it. | ☐ | ☐ |
| 4.3 | Watch the balance when Home opens. | The balance counts up to its value. | ☐ | ☐ |
| 4.4 | Tap the **eye** icon on the balance card. | Amounts are hidden. Tap again and they show. | ☐ | ☐ |
| 4.5 | Look at the weekly spending card. | Spending bars show one bar per day, with the highest day clearly taller. | ☐ | ☐ |
| 4.6 | Set a budget and add expenses. | The budget card shows spent against the limit and the bar fills. | ☐ | ☐ |
| 4.7 | Look at the sync status label under the header. | Shows "Synced" when up to date, "Syncing..." while syncing. | ☐ | ☐ |
| 4.8 | Pull down on Home. | The spinner shows, data reloads and a sync starts. | ☐ | ☐ |
| 4.9 | Force-close and reopen the app. | Skeleton placeholders show briefly, then are replaced by real data. | ☐ | ☐ |

## 5. Transactions

| # | Action | Expected result | Pass | Fail |
|---|--------|-----------------|------|------|
| 5.1 | Open the Transactions list and tap **All**, **Income**, **Expense**. | The list filters to match each chip. | ☐ | ☐ |
| 5.2 | Add entries dated today and yesterday. | The list is grouped under **Today** and **Yesterday** headings. Older days show a date. | ☐ | ☐ |
| 5.3 | Swipe an entry left. | A delete action shows. Confirming removes the entry and the totals update. | ☐ | ☐ |
| 5.4 | Swipe partway and let go. | The row snaps back and nothing is deleted. | ☐ | ☐ |
| 5.5 | Tap an entry. | Transaction details open for that entry. | ☐ | ☐ |

## 6. Transaction details

| # | Action | Expected result | Pass | Fail |
|---|--------|-----------------|------|------|
| 6.1 | Open an entry and check the details. | Amount, category, date, payment method and note match what was saved. | ☐ | ☐ |
| 6.2 | Tap **Share**. | The Android share sheet opens with a text summary of the entry. | ☐ | ☐ |
| 6.3 | Tap **Edit**, change the amount, and save. | The details and the list show the new amount. | ☐ | ☐ |
| 6.4 | Tap **Delete**. | A confirmation appears. | ☐ | ☐ |
| 6.5 | Cancel the confirmation. | Entry stays. | ☐ | ☐ |
| 6.6 | Delete again and confirm. | Entry is removed and you return to the list. | ☐ | ☐ |
| 6.7 | Look for the tip card on an entry. | A tip card shows and its text makes sense for the entry. | ☐ | ☐ |

## 7. Insights

| # | Action | Expected result | Pass | Fail |
|---|--------|-----------------|------|------|
| 7.1 | Open Insights (Dashboard tab). | Shows an Expense summary, a line chart and a category list. | ☐ | ☐ |
| 7.2 | Switch **Expense** to **Income** and back. | Chart, total and categories change each time. | ☐ | ☐ |
| 7.3 | Tap each range chip: **7D**, **1M**, **3M**, **1Y**, **ALL**. | The selected chip highlights, the period label changes ("Last 7 days" ... "All time") and the data reloads. | ☐ | ☐ |
| 7.4 | Watch the line chart when it loads or changes range. | The line draws in with an animation. | ☐ | ☐ |
| 7.5 | Tap a category in the list. | The view filters to that category (and shows its entries). Tap again to clear. | ☐ | ☐ |
| 7.6 | Turn on airplane mode and open Insights. | Shows "Offline, showing data stored on this phone" with local data. | ☐ | ☐ |

## 8. Add transaction

| # | Action | Expected result | Pass | Fail |
|---|--------|-----------------|------|------|
| 8.1 | Tap the add button. Type an amount. | The amount field accepts numbers only and shows the value clearly. | ☐ | ☐ |
| 8.2 | Switch **Expense** to **Income** and back. | The screen colours and the category list change to match. | ☐ | ☐ |
| 8.3 | Type a note such as "Lunch at cafe". | A category is suggested automatically as a chip. | ☐ | ☐ |
| 8.4 | Tap a different category in the grid. | The chosen category highlights and replaces the suggestion. | ☐ | ☐ |
| 8.5 | Change the date. | The date picker opens and the chosen date shows. | ☐ | ☐ |
| 8.6 | Choose a payment method. | The chosen method shows as selected. | ☐ | ☐ |
| 8.7 | Tap **Save**. | You feel a short haptic tap and the Success screen shows. | ☐ | ☐ |
| 8.8 | Try to save with no amount. | A validation message shows and nothing is saved. | ☐ | ☐ |

## 9. Success

| # | Action | Expected result | Pass | Fail |
|---|--------|-----------------|------|------|
| 9.1 | Save an entry and watch the Success screen. | Confetti falls. | ☐ | ☐ |
| 9.2 | Watch the centre of the screen. | A check mark animates in. | ☐ | ☐ |
| 9.3 | Save an expense in a category with a budget. | A budget bar shows how much of the budget is used. | ☐ | ☐ |
| 9.4 | Tap the first button (add another / view entry). | It goes where its label says. | ☐ | ☐ |
| 9.5 | Tap the second button (back to Home). | Goes to Home and the new entry is in the list and the balance. | ☐ | ☐ |

## 10. Scan receipt

| # | Action | Expected result | Pass | Fail |
|---|--------|-----------------|------|------|
| 10.1 | Open Scan receipt for the first time. | The system **camera permission** prompt shows with the text "Used to scan receipts". | ☐ | ☐ |
| 10.2 | Deny, then reopen. | A clear message explains the camera is needed, with a way to try again or open settings. | ☐ | ☐ |
| 10.3 | Allow the camera. | The camera preview shows with **corner brackets** over the frame. | ☐ | ☐ |
| 10.4 | Tap the **flash** toggle. | The torch turns on and off and the icon changes. | ☐ | ☐ |
| 10.5 | Photograph a test receipt and tap capture. | A processing state shows, then the Add screen opens. | ☐ | ☐ |
| 10.6 | Check the Add screen. | Amount, date and merchant/note are prefilled where found and can be edited. | ☐ | ☐ |
| 10.7 | Turn on airplane mode and scan again. | A message says the scan is offline and the app falls back to a basic on-device guess. The photo is not wasted. | ☐ | ☐ |

## 11. Notifications and payment capture

| # | Action | Expected result | Pass | Fail |
|---|--------|-----------------|------|------|
| 11.1 | With unread items, look at the Home bell. | The bell shows a badge or dot. | ☐ | ☐ |
| 11.2 | Open the bell (Notifications screen). | The list shows alerts, newest first. Opening clears the unread dot. | ☐ | ☐ |
| 11.3 | Open the Pending payments screen (Import notifications). | Captured payment alerts show with merchant, date, and Paid/Received. | ☐ | ☐ |
| 11.4 | Tap **Add** on one pending item (this is the Confirm action). | The entry is saved and leaves the pending list. | ☐ | ☐ |
| 11.5 | Edit a pending item before saving. | **Not built yet** on this screen: it has Add, Dismiss and Add all only. Record what you see. | ☐ | ☐ |
| 11.6 | Tap **Dismiss** on one pending item (this is the Ignore action). | The item leaves the list and is not saved. It does not come back after a restart. | ☐ | ☐ |
| 11.7 | Tap **Add all**. | All remaining items are saved. | ☐ | ☐ |
| 11.8 | With notification access off, open the Pending screen. | A note says "Notification access is off" with an **Enable notification access** button. | ☐ | ☐ |
| 11.9 | Tap the button and turn on access for Expense Tracker in Android settings. | Returning to the app, the note is gone. | ☐ | ☐ |
| 11.10 | Send a test payment alert (a test notification with a made-up amount and merchant). | It shows up as a pending item. | ☐ | ☐ |
| 11.11 | Turn the access off again in Android settings. | The note comes back and no new alerts are captured. | ☐ | ☐ |

## 12. Profile and settings

| # | Action | Expected result | Pass | Fail |
|---|--------|-----------------|------|------|
| 12.1 | Open Profile. | The coin mark shows at the top with your name or initials. | ☐ | ☐ |
| 12.2 | Look at the stat cards. | Numbers match your data (entries, totals). | ☐ | ☐ |
| 12.3 | Scroll the settings list. | Rows show and each one opens its screen or toggles. | ☐ | ☐ |
| 12.4 | Turn on **Security and app lock**. | Asks for fingerprint/face if set up, or says it is not available. | ☐ | ☐ |
| 12.5 | Open **About**. | Shows the logo and "Version 1.0.0" (or the current version). | ☐ | ☐ |
| 12.6 | Tap **Log out**. | A confirmation shows. Confirming returns to Login. | ☐ | ☐ |
| 12.7 | Log back in. | Your data is back. | ☐ | ☐ |

## 13. AI chat

| # | Action | Expected result | Pass | Fail |
|---|--------|-----------------|------|------|
| 13.1 | Tap the floating AI button. | The chat opens with three suggestion chips ("Create a budget", "How can I save more?", "Analyze spending"). | ☐ | ☐ |
| 13.2 | Tap a suggestion chip. | The question is sent as your message. | ☐ | ☐ |
| 13.3 | Watch right after sending. | A **Thinking** indicator (animated dots) shows. | ☐ | ☐ |
| 13.4 | Watch the reply. | The answer appears with a typing effect. | ☐ | ☐ |
| 13.5 | Type your own question and send. | You get a relevant reply. | ☐ | ☐ |
| 13.6 | With no connection, send a question. | A clear error or offline message shows and the app does not freeze. | ☐ | ☐ |
| 13.7 | Tap the **back** button (and the Android back gesture). | Returns to the previous screen. | ☐ | ☐ |

## 14. Offline and sync

| # | Action | Expected result | Pass | Fail |
|---|--------|-----------------|------|------|
| 14.1 | Turn on airplane mode and open the app. | Home still loads from the phone. | ☐ | ☐ |
| 14.2 | Add a new entry while offline. | It saves and shows in the list. | ☐ | ☐ |
| 14.3 | Edit an existing entry while offline. | The edit shows straight away. | ☐ | ☐ |
| 14.4 | Look at the top of Home. | A dark gray banner shows "Offline, N changes waiting" with the right N (1 change is singular). | ☐ | ☐ |
| 14.5 | Check the sync label. | The label under the header also reads "Offline, N changes waiting". | ☐ | ☐ |
| 14.6 | Turn airplane mode off. | Sync starts on its own ("Syncing...") without opening Settings. | ☐ | ☐ |
| 14.7 | Wait for it to finish. | The banner disappears and the label says "Synced". | ☐ | ☐ |
| 14.8 | Log in on a second device or web with the same account. | The offline add and edit are there. | ☐ | ☐ |
| 14.9 | Edit the same entry offline and with the server in a failed state (for example, server asleep). | The app keeps the changes, retries later (about 30 s, 2 min, then 10 min) and the banner says changes are waiting. | ☐ | ☐ |

Note on 14.4: the banner now shows at the top of Home. It was added in the latest change and has not been run on a phone yet, so it was **not confirmed** on a device until this step passes.

## 15. Reminders

| # | Action | Expected result | Pass | Fail |
|---|--------|-----------------|------|------|
| 15.1 | Open Settings, Reminders, and turn the reminder on. | The notification permission prompt shows the first time. After allowing, the default time reads 18:00 (6 PM). | ☐ | ☐ |
| 15.2 | Leave the phone with no entries added today until 6 PM (or set the time to a couple of minutes ahead). | A reminder notification arrives at that time. | ☐ | ☐ |
| 15.3 | Change the reminder time. | The new time shows and the reminder fires at the new time, not the old one. | ☐ | ☐ |
| 15.4 | Add an entry today, then open Home. | No reminder banner shows. | ☐ | ☐ |
| 15.5 | With no entries today, open Home. | An in-app banner asks you to add today's entries, with an **Add now** button and a dismiss option. | ☐ | ☐ |
| 15.6 | Dismiss the banner and reopen Home. | It stays hidden for the rest of today. | ☐ | ☐ |
| 15.7 | Turn the reminder off. | No notification arrives at the set time. | ☐ | ☐ |

## 16. Accessibility

| # | Action | Expected result | Pass | Fail |
|---|--------|-----------------|------|------|
| 16.1 | Set the phone's font size to **Largest** and open Home, Add, Login and Profile. | Text grows, nothing is cut off, buttons stay tappable and no text overlaps. | ☐ | ☐ |
| 16.2 | Turn on **TalkBack** and swipe through Home. | Each control is read with a useful name (for example "Share transaction", "Unlock with fingerprint", "App lock"). | ☐ | ☐ |
| 16.3 | With TalkBack on, add an entry. | Fields, chips and Save can all be reached and used. | ☐ | ☐ |
| 16.4 | With TalkBack on, go offline. | The offline banner is announced. | ☐ | ☐ |
| 16.5 | Turn on **Remove animations** (reduce motion) in Android settings, then open the splash, onboarding, Scan receipt and Success. | Animations are reduced or skipped, and the app still works and shows all content. | ☐ | ☐ |

## Report a bug

When something fails, write down the following so it can be fixed fast:

1. **Screen.** Which screen you were on (for example "Add transaction").
2. **Steps.** The exact steps, numbered, starting from a known place (for example "From Home, tap +, type 250, ...").
3. **Expected result.** What the checklist said should happen (include the checklist step number, for example 8.7).
4. **Actual result.** What really happened, including any error message word for word.
5. **Screenshot.** Take a screenshot (or a screen recording for animations) at the moment it went wrong.
6. **Device.** Phone model, Android version, app version, and whether you were online or offline.

Do not include real bank, card, phone or personal details in screenshots. Blur or crop them first.
