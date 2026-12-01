import { addNotificationCandidate } from './db';
import { parseNotification, type RawNotification } from './notificationParser';

/**
 * Entry point for react-native-android-notification-listener's headless JS task.
 * Runs even while the app is closed/backgrounded, so it must not depend on React UI.
 */
export default async function notificationHeadlessTask({ notification }: { notification?: string }) {
  if (!notification) return;
  let raw: RawNotification;
  try {
    raw = JSON.parse(notification);
  } catch {
    return;
  }
  const parsed = parseNotification(raw);
  if (!parsed) return;
  await addNotificationCandidate({
    type: parsed.type,
    amount: parsed.amount,
    merchant: parsed.merchant,
    date: parsed.date,
    rawText: parsed.rawText,
  });
}
