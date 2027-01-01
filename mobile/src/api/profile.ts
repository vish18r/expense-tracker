import * as SecureStore from 'expo-secure-store';
import { apiFetch } from './client';
import { loadOfflineCache, saveOfflineCache } from '../offlineCache';

const STATS_CACHE_KEY = 'profile:stats';

export type ProfileStats = { balance: number; totalSavedThisMonth: number; initials: string };

/** Profile stats from the server, with the last good copy saved on the phone for offline use. */
export async function fetchProfileStats(): Promise<ProfileStats | null> {
  try {
    const s = await apiFetch<Partial<ProfileStats>>('/api/me/stats');
    const stats: ProfileStats = { balance: Number(s.balance ?? 0), totalSavedThisMonth: Number(s.totalSavedThisMonth ?? 0), initials: s.initials ?? '' };
    void saveOfflineCache(STATS_CACHE_KEY, stats).catch(() => {});
    return stats;
  } catch {
    const cached = await loadOfflineCache<ProfileStats>(STATS_CACHE_KEY).catch(() => null);
    return cached ? cached.value : null;
  }
}

export async function updateProfileName(name: string): Promise<void> {
  await apiFetch('/api/me/profile', { method: 'PUT', body: JSON.stringify({ name }) });
}

const BIOMETRIC_KEY = 'pref_biometric_lock';
const AI_KEY = 'pref_ai_suggestions';

export async function getBiometricLock(): Promise<boolean> {
  return (await SecureStore.getItemAsync(BIOMETRIC_KEY)) === '1';
}
export async function setBiometricLock(on: boolean): Promise<void> {
  await SecureStore.setItemAsync(BIOMETRIC_KEY, on ? '1' : '0');
}
export async function getAiSuggestions(): Promise<boolean> {
  return (await SecureStore.getItemAsync(AI_KEY)) !== '0';
}
export async function setAiSuggestions(on: boolean): Promise<void> {
  await SecureStore.setItemAsync(AI_KEY, on ? '1' : '0');
}
