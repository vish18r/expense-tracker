import { useSyncExternalStore } from 'react';
import { getPayeeNames, renamePayee } from './db';

let names: Record<string, string> = {};
let renameTarget: string | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export async function refreshPayeeNames(): Promise<void> {
  try {
    names = await getPayeeNames();
    emit();
  } catch {
    // db not ready
  }
}

/** Saves a rename locally (works offline, synced later) and updates every list instantly. */
export async function savePayeeRename(raw: string, displayName: string): Promise<void> {
  await renamePayee(raw, displayName);
  await refreshPayeeNames();
}

export const openRename = (raw: string) => {
  renameTarget = raw;
  emit();
};
export const closeRename = () => {
  renameTarget = null;
  emit();
};

export function usePayeeNames(): Record<string, string> {
  return useSyncExternalStore(subscribe, () => names);
}
export function useRenameTarget(): string | null {
  return useSyncExternalStore(subscribe, () => renameTarget);
}
