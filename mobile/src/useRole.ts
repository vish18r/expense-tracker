import { useEffect, useSyncExternalStore } from 'react';
import * as SecureStore from 'expo-secure-store';
import { fetchMe, isLoggedIn } from './api/client';
import { normalizeRole, type Role } from './menuItems';

const PROFILE_CACHE_KEY = 'profile_cache_v1';

export type WhoAmI = { role: Role | undefined; name: string; email: string; ready: boolean };

let state: WhoAmI = { role: undefined, name: '', email: '', ready: false };
let loadedFromCache = false;
let refreshing = false;
const listeners = new Set<() => void>();

function set(next: WhoAmI) {
  state = next;
  listeners.forEach((l) => l());
}

function fromMe(m: { firstName?: string; lastName?: string; email?: string; role?: unknown }): WhoAmI {
  return {
    role: normalizeRole(m.role),
    name: `${m.firstName ?? ''} ${m.lastName ?? ''}`.trim(),
    email: m.email ?? '',
    ready: true,
  };
}

async function loadCache() {
  if (loadedFromCache) return;
  loadedFromCache = true;
  try {
    const raw = await SecureStore.getItemAsync(PROFILE_CACHE_KEY);
    if (raw) set(fromMe(JSON.parse(raw)));
  } catch {
    // A missing or corrupt cache just means we wait for the server.
  }
}

/** Refreshes the signed-in user's role/name from the server and caches them (silently ignores failures). */
export async function refreshWhoAmI(): Promise<void> {
  if (refreshing) return;
  refreshing = true;
  try {
    if (!(await isLoggedIn())) return;
    const me = await fetchMe();
    set(fromMe(me));
    SecureStore.setItemAsync(PROFILE_CACHE_KEY, JSON.stringify(me)).catch(() => {});
  } catch {
    // Offline or session expired: keep whatever we cached.
  } finally {
    refreshing = false;
  }
}

/** Forget the signed-in user (call on log out so the next account does not inherit the role). */
export function clearWhoAmI(): void {
  loadedFromCache = false;
  SecureStore.deleteItemAsync(PROFILE_CACHE_KEY).catch(() => {});
  set({ role: undefined, name: '', email: '', ready: false });
}

export function useWhoAmI(): WhoAmI {
  useEffect(() => {
    loadCache().then(() => refreshWhoAmI());
  }, []);
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
    () => state,
  );
}

export function useRole(): Role | undefined {
  return useWhoAmI().role;
}
