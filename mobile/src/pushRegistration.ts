import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { apiFetch, isLoggedIn } from './api/client';

/**
 * Registers this phone's Expo push token with the backend, so release notifications can reach it.
 * Silent and best effort: does nothing when signed out, on simulators, without permission, or offline.
 */
export async function registerExpoPushToken(): Promise<void> {
  try {
    if (!Device.isDevice) return;
    if (!(await isLoggedIn())) return;
    const permission = await Notifications.getPermissionsAsync();
    if (permission.status !== 'granted') return;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    if (!projectId) return;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    if (!token) return;
    await apiFetch<unknown>('/api/push/expo-token', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
  } catch {
    // Offline or server unreachable: the next launch tries again.
  }
}
