import {sessionChanged} from './sessionExit';
import * as SecureStore from 'expo-secure-store';
import * as FileSystem from 'expo-file-system/legacy';
import * as Notifications from 'expo-notifications';
import NetInfo from '@react-native-community/netinfo';
import { wipeAllLocalData } from './db';
import { setCaptureDebug } from './captureDebug';
import { notifyCollectionChanged } from './collectionEvents';
import { resetSyncStatus } from './syncStatus';
import { clearWhoAmI } from './useRole';
import { SECURE_STORE_KEYS, isUserFileName, wipeLocalData, type DeleteFlowDeps } from './accountDeletion';
import { deleteMyAccount } from './api/account';
import { deleteAllProfilePhotos } from './profilePhoto';

/** False only when the phone clearly has no internet; real connectivity problems show up on the request itself. */
export async function isDeviceOnline(): Promise<boolean> {
  try {
    const state = await NetInfo.fetch();
    return state.isConnected !== false && state.isInternetReachable !== false;
  } catch {
    return true;
  }
}

async function deleteLocalFiles(): Promise<void> {
  const dir = FileSystem.documentDirectory;
  if (!dir) return;
  await FileSystem.deleteAsync(`${dir}receipts/`, { idempotent: true });
  if (FileSystem.cacheDirectory) {
    await FileSystem.deleteAsync(`${FileSystem.cacheDirectory}expense-tracker-backup.json`, { idempotent: true });
  }
  await deleteAllProfilePhotos();
  const names = await FileSystem.readDirectoryAsync(dir);
  for (const name of names) {
    if (isUserFileName(name)) {
      await FileSystem.deleteAsync(`${dir}${name}`, { idempotent: true });
    }
  }
}

/** Removes everything the account left on this phone. Call only after the server confirmed the deletion. */
export function wipeThisPhone(): Promise<string[]> {
  return wipeLocalData({
    cancelScheduledNotifications: () => Notifications.cancelAllScheduledNotificationsAsync(),
    wipeDatabase: () => wipeAllLocalData(),
    clearSecureStore: async () => {
      for (const key of SECURE_STORE_KEYS) {
        await SecureStore.deleteItemAsync(key).catch(() => {});
      }
    },
    deleteLocalFiles,
    clearMemoryState: () => {
      sessionChanged(false);
      clearWhoAmI();
      setCaptureDebug(false);
      resetSyncStatus();
      notifyCollectionChanged();
    },
  });
}

export const realDeleteFlowDeps: DeleteFlowDeps = {
  isOnline: isDeviceOnline,
  deleteOnServer: deleteMyAccount,
  wipeLocal: async () => {
    await wipeThisPhone();
  },
};
