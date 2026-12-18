import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { hasEntriesToday } from './db';

const DAILY_REMINDER_IDENTIFIER = 'daily-expense-reminder';
const REMINDER_ENABLED_KEY = 'reminder_enabled';
const REMINDER_HOUR_KEY = 'reminder_hour';
const REMINDER_MINUTE_KEY = 'reminder_minute';
const REMINDER_UPDATED_AT_KEY = 'reminder_updated_at';
const REMINDER_DIRTY_KEY = 'reminder_dirty';

export const DEFAULT_REMINDER_HOUR = 18;
export const DEFAULT_REMINDER_MINUTE = 0;

export type ReminderSettings = { enabled: boolean; hour: number; minute: number };

/** Reads the saved reminder settings from secure storage (never plain files). */
export async function getReminderSettings(): Promise<ReminderSettings> {
  const [enabledStr, hourStr, minuteStr] = await Promise.all([
    SecureStore.getItemAsync(REMINDER_ENABLED_KEY),
    SecureStore.getItemAsync(REMINDER_HOUR_KEY),
    SecureStore.getItemAsync(REMINDER_MINUTE_KEY),
  ]);
  return {
    enabled: enabledStr === 'true',
    hour: hourStr ? Number(hourStr) : DEFAULT_REMINDER_HOUR,
    minute: minuteStr ? Number(minuteStr) : DEFAULT_REMINDER_MINUTE,
  };
}

/** Saves reminder settings to secure storage and marks them for upload to the server. */
export async function saveReminderSettings(settings: ReminderSettings): Promise<void> {
  await writeReminderLocal(settings, Date.now());
  await SecureStore.setItemAsync(REMINDER_DIRTY_KEY, 'true');
}

/** Writes settings without marking them dirty (used when applying the server's copy). */
export async function writeReminderLocal(settings: ReminderSettings, updatedAtMs: number): Promise<void> {
  await Promise.all([
    SecureStore.setItemAsync(REMINDER_ENABLED_KEY, String(settings.enabled)),
    SecureStore.setItemAsync(REMINDER_HOUR_KEY, String(settings.hour)),
    SecureStore.setItemAsync(REMINDER_MINUTE_KEY, String(settings.minute)),
    SecureStore.setItemAsync(REMINDER_UPDATED_AT_KEY, String(updatedAtMs)),
  ]);
}

export async function readReminderSyncState(): Promise<{ dirty: boolean; updatedAtMs: number }> {
  const [dirty, updated] = await Promise.all([
    SecureStore.getItemAsync(REMINDER_DIRTY_KEY),
    SecureStore.getItemAsync(REMINDER_UPDATED_AT_KEY),
  ]);
  return { dirty: dirty === 'true', updatedAtMs: updated ? Number(updated) : 0 };
}

export async function clearReminderDirty(): Promise<void> {
  await SecureStore.setItemAsync(REMINDER_DIRTY_KEY, 'false');
}

/**
 * Design choice: Expo's local notification triggers don't support forcing a timezone
 * independent of the device's own clock -- there is no such option in expo-notifications.
 * The simplest option (and the one chosen here) is to schedule by device-local hour/minute,
 * which is correct for the intended audience (phones already set to India/Asia-Kolkata time).
 */

/**
 * Suppresses the reminder notification if today already has at least one logged entry.
 * This only runs while the app process is alive to handle it (foreground, or briefly in the
 * background on some OS versions) -- if the check can't be made, the notification is shown.
 */
Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const isDailyReminder = notification.request.identifier === DAILY_REMINDER_IDENTIFIER;
    if (isDailyReminder) {
      try {
        const alreadyLogged = await hasEntriesToday();
        if (alreadyLogged) {
          return {
            shouldShowBanner: false,
            shouldShowList: false,
            shouldPlaySound: false,
            shouldSetBadge: false,
          };
        }
      } catch {
        // Check failed -- fall through and show the reminder anyway.
      }
    }
    return {
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    };
  },
});

/** Requests notification permission. Required on Android 13+ and iOS. */
export async function requestPermission(): Promise<boolean> {
  if (Platform.OS === 'android' && !Device.isDevice) {
    return false;
  }
  const existing = await Notifications.getPermissionsAsync();
  if (existing.granted) return true;
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

/** Cancels any existing daily reminder, then schedules a new repeating one at hour:minute. */
export async function scheduleDailyReminder(hour: number, minute: number): Promise<void> {
  await cancelDailyReminder();
  await Notifications.scheduleNotificationAsync({
    identifier: DAILY_REMINDER_IDENTIFIER,
    content: {
      title: "Log today's expenses",
      body: 'Take 30 seconds to add what you spent today.',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
    },
  });
}

/** Cancels the scheduled daily reminder, if any. */
export async function cancelDailyReminder(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(DAILY_REMINDER_IDENTIFIER);
}

const REMINDER_DISMISSED_DATE_KEY = 'reminderDismissedDate';

/** Returns true if the in-app reminder banner was already dismissed today. */
export async function isReminderDismissedToday(): Promise<boolean> {
  const dismissedDate = await SecureStore.getItemAsync(REMINDER_DISMISSED_DATE_KEY);
  const today = new Date().toISOString().slice(0, 10);
  return dismissedDate === today;
}

/** Records today's date as dismissed, so the banner doesn't show again until a new day. */
export async function dismissReminderForToday(): Promise<void> {
  const today = new Date().toISOString().slice(0, 10);
  await SecureStore.setItemAsync(REMINDER_DISMISSED_DATE_KEY, today);
}

export { DAILY_REMINDER_IDENTIFIER };
