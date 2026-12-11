import * as SecureStore from 'expo-secure-store';
import { apiFetch } from './client';

export type ProfileStats = { balance: number; totalSavedThisMonth: number; initials: string };

export async function fetchProfileStats(): Promise<ProfileStats | null> {
  try {
    const s = await apiFetch<Partial<ProfileStats>>('/api/me/stats');
    return { balance: Number(s.balance ?? 0), totalSavedThisMonth: Number(s.totalSavedThisMonth ?? 0), initials: s.initials ?? '' };
  } catch {
    return null;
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
