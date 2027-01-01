import { Alert } from 'react-native';
import * as Updates from 'expo-updates';
import * as Notifications from 'expo-notifications';
import Storage from 'expo-sqlite/kv-store';

const NOTIFIED_KEY = 'app_update_notified_id';

/** Shows one push notification per published update, so users are not pinged on every launch. */
async function notifyOnce(updateId: string): Promise<void> {
  try {
    if (Storage.getItemSync(NOTIFIED_KEY) === updateId) return;
    const permission = await Notifications.getPermissionsAsync();
    if (permission.status !== 'granted') return;
    Storage.setItemSync(NOTIFIED_KEY, updateId);
    await Notifications.scheduleNotificationAsync({
      content: { title: 'MoneyLife update ready', body: 'Tap to update now.', data: { type: 'APP_UPDATE' } },
      trigger: null,
    });
  } catch {
    // Notifications are best effort; the in-app pop-up still appears.
  }
}

/** Asks the update server; if a newer version exists, downloads it, notifies, and offers a restart. */
async function checkAndOffer(manual: boolean): Promise<void> {
  const check = await Updates.checkForUpdateAsync();
  if (!check.isAvailable) {
    if (manual) Alert.alert('Up to date', 'You already have the latest version of MoneyLife.');
    return;
  }
  await Updates.fetchUpdateAsync();
  const updateId = String((check.manifest as { id?: string } | undefined)?.id ?? 'latest');
  await notifyOnce(updateId);
  Alert.alert('Update available', 'A new version of MoneyLife is ready. Update now to get the latest features and fixes.', [
    { text: 'Later', style: 'cancel' },
    { text: 'Update now', onPress: () => void Updates.reloadAsync() },
  ]);
}

/** Runs on app start. Silent when there is no update, offline, or the update server is unreachable. */
export async function promptForAppUpdate() {
  if (__DEV__ || !Updates.isEnabled) return;
  try {
    await checkAndOffer(false);
  } catch {
    // Offline or update server unreachable: the app keeps running on the installed version.
  }
}

/** Triggered by the user from Profile. Reports every outcome so the user knows what happened. */
export async function checkForAppUpdateNow(): Promise<void> {
  if (__DEV__ || !Updates.isEnabled) {
    Alert.alert('Updates unavailable', 'Updates can only be checked in the installed app, not in development builds.');
    return;
  }
  try {
    await checkAndOffer(true);
  } catch {
    Alert.alert('Could not check', 'Connect to the internet and try again.');
  }
}

export type UpdateStatus = 'available' | 'current' | 'unavailable';

/** Asks the update server without showing a pop-up. Used by the Settings screen to show "Update available". */
export async function getAppUpdateStatus(): Promise<UpdateStatus> {
  if (__DEV__ || !Updates.isEnabled) return 'unavailable';
  try {
    const check = await Updates.checkForUpdateAsync();
    return check.isAvailable ? 'available' : 'current';
  } catch {
    return 'unavailable';
  }
}

/** Opened by tapping an update push or the in-app update card. Updates straight away when one is ready. */
export async function updateNowFromNotice(): Promise<void> {
  if (__DEV__ || !Updates.isEnabled) {
    Alert.alert('Updates unavailable', 'Updates can only be installed in the released app, not in development builds.');
    return;
  }
  const check = await Updates.checkForUpdateAsync();
  if (!check.isAvailable) {
    Alert.alert('Up to date', 'You already have the latest version of MoneyLife.');
    return;
  }
  await Updates.fetchUpdateAsync();
  await Updates.reloadAsync();
}

/** Downloads the newest version and restarts the app on it. Called from Settings when the user taps "Update now". */
export async function applyAppUpdate(): Promise<void> {
  await Updates.fetchUpdateAsync();
  await Updates.reloadAsync();
}
