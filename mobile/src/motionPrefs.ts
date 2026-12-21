// "Reduce animations" switch from Settings → Appearance. Saved on the phone; read once at app start.
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';

const KEY = 'reduce_animations_v1';
let value = false;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());

export async function loadReduceAnimations(): Promise<void> {
  try {
    value = (await SecureStore.getItemAsync(KEY)) === '1';
  } catch {
    value = false;
  }
  emit();
}

export async function setReduceAnimations(on: boolean): Promise<void> {
  value = on;
  emit();
  try {
    await SecureStore.setItemAsync(KEY, on ? '1' : '0');
  } catch {
    // The choice still applies for this session.
  }
}

export function useReduceAnimationsPref(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => value,
    () => value,
  );
}
