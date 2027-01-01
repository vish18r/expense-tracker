import { Alert, AppState, type AppStateStatus } from 'react-native';
import * as Updates from 'expo-updates';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import Storage from 'expo-sqlite/kv-store';

const NOTIFIED_KEY = 'app_update_notified_id';
const UP_TO_DATE = 'Your app is up to date';

// One automatic pop-up per app session. A new launch is a new session, so a pending update shows again after "Later".
let popupShownThisSession = false;
let checking = false;

function currentVersion(): string {
  return Constants.expoConfig?.version ?? 'unknown';
}

function updateIdOf(manifest: unknown): string {
  return String((manifest as { id?: string } | undefined)?.id ?? 'latest');
}

function availableVersionOf(manifest: unknown, updateId: string): string {
  const fromManifest = (manifest as { extra?: { expoClient?: { version?: string } } } | undefined)?.extra?.expoClient?.version;
  return fromManifest ?? `update ${updateId.slice(0, 8)}`;
}

function reasonOf(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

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

/** Downloads the update the user asked for, then restarts on it. Failures show the real reason and a Retry button. */
async function downloadAndRestart(): Promise<void> {
  try {
    const fetched = await Updates.fetchUpdateAsync();
    if (!fetched.isNew) {
      Alert.alert(UP_TO_DATE, `MoneyLife ${currentVersion()} is the latest version.`);
      return;
    }
    await Updates.reloadAsync();
  } catch (e) {
    Alert.alert('Update failed', `${reasonOf(e, 'The update could not be downloaded.')} Check your connection and tap Retry.`, [
      { text: 'Later', style: 'cancel' },
      { text: 'Retry', onPress: () => void downloadAndRestart() },
    ]);
  }
}

/** Asks the update server. Returns true when a pop-up was shown. The download waits for the user's choice. */
async function checkAndOffer(manual: boolean): Promise<boolean> {
  const check = await Updates.checkForUpdateAsync();
  if (!check.isAvailable) {
    if (manual) Alert.alert(UP_TO_DATE, `MoneyLife ${currentVersion()} is the latest version.`);
    return false;
  }
  if (!manual && popupShownThisSession) return false;
  popupShownThisSession = true;
  const updateId = updateIdOf(check.manifest);
  void notifyOnce(updateId);
  Alert.alert(
    'App Update Available',
    `A new version is available with improvements, new features and bug fixes.\n\nCurrent version ${currentVersion()}\nAvailable version ${availableVersionOf(check.manifest, updateId)}`,
    [
      { text: 'Later', style: 'cancel' },
      { text: 'Update Now', onPress: () => void downloadAndRestart() },
    ],
  );
  return true;
}

/** Runs on app start and on every return to the foreground. Silent when there is no update or the check fails. */
export async function promptForAppUpdate(): Promise<void> {
  if (__DEV__ || !Updates.isEnabled || checking) return;
  checking = true;
  try {
    await checkAndOffer(false);
  } catch {
    // Offline or update server unreachable: keep running on the installed version and check again on resume.
  } finally {
    checking = false;
  }
}

/** Re-checks when the app comes back to the foreground. Returns the unsubscribe function for useEffect. */
export function watchAppUpdates(): () => void {
  const onChange = (state: AppStateStatus) => {
    if (state === 'active') void promptForAppUpdate();
  };
  const sub = AppState.addEventListener('change', onChange);
  return () => sub.remove();
}

/** Settings → Check for update. Always reports the real outcome. */
export async function checkForAppUpdateNow(): Promise<void> {
  if (__DEV__ || !Updates.isEnabled) {
    Alert.alert('Updates unavailable', 'Updates can only be installed in the released app, not in development builds.');
    return;
  }
  try {
    await checkAndOffer(true);
  } catch (e) {
    Alert.alert('Could not check for update', reasonOf(e, 'The update server did not respond. Please try again.'));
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
  try {
    const check = await Updates.checkForUpdateAsync();
    if (!check.isAvailable) {
      Alert.alert(UP_TO_DATE, `MoneyLife ${currentVersion()} is the latest version.`);
      return;
    }
    await downloadAndRestart();
  } catch (e) {
    Alert.alert('Could not check for update', reasonOf(e, 'The update server did not respond. Please try again.'));
  }
}

/** Downloads the newest version and restarts the app on it. Called from Settings when the user taps "Update now". */
export async function applyAppUpdate(): Promise<void> {
  await Updates.fetchUpdateAsync();
  await Updates.reloadAsync();
}
