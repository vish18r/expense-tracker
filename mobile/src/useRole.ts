import { useEffect, useSyncExternalStore } from 'react';
import * as SecureStore from 'expo-secure-store';
import { router } from 'expo-router';
import { AuthError,belongsToSignedInAccount,clearToken,fetchMe,getToken,getMustChangePassword } from './api/client';
import { normalizeRole, type Role } from './menuItems';

const PROFILE_CACHE_KEY = 'profile_cache_v1';

export type WhoAmI = { role: Role | undefined; name: string; email: string; phoneNumber?: string; shopName?: string; ready: boolean };

let state: WhoAmI = { role: undefined, name: '', email: '', ready: false };
let loadedFromCache = false;
let refreshing = false;
let booted=false;
let launchProfile: {token:string; role:Role; at:number} | undefined;

export function takeLaunchProfile(token:string) {
  const profile = launchProfile;
  launchProfile = undefined;
  return profile?.token === token && Date.now()-profile.at < 5000 ? profile : undefined;
}
let bootstrap:Promise<void>|undefined;
export function bootstrapRole(){
  return bootstrap??=(async()=>{
    if(await getToken() && !(await getMustChangePassword())) {
      await loadCache();
      await refreshWhoAmI();
    }
    booted=true;
  })();
}
const listeners = new Set<() => void>();

function set(next: WhoAmI) {
  if ((Object.keys({...state,...next}) as (keyof WhoAmI)[]).every(k=>state[k]===next[k])) return;
  state = next;
  listeners.forEach((l) => l());
}

function fromMe(m: { firstName?: string; lastName?: string; email?: string; phoneNumber?: string; shopName?: string; role?: unknown }): WhoAmI {
  return {
    role: normalizeRole(m.role),
    name: `${m.firstName ?? ''} ${m.lastName ?? ''}`.trim(),
    email: m.email ?? '',
    phoneNumber: m.phoneNumber,
    shopName: m.shopName,
    ready: true,
  };
}

async function loadCache() {
  if (loadedFromCache) return;
  loadedFromCache = true;
  try {
    const raw = await SecureStore.getItemAsync(PROFILE_CACHE_KEY);
    if (raw) {
      const cached = JSON.parse(raw);
      // Only use the cached profile if it is the signed-in account's own.
      if (await belongsToSignedInAccount(cached.email)) set(fromMe(cached));
    }
  } catch {
    // A missing or corrupt cache just means we wait for the server.
  }
}

/** Refreshes the signed-in user's role/name from the server and caches them (silently ignores failures). */
export async function refreshWhoAmI(): Promise<void> {
  if (refreshing) return;
  refreshing = true;
  let token:string|null=null;
  try {
    token=await getToken();
    if (!token||await getMustChangePassword())return;
    const me = await fetchMe();
    if(token!==await getToken())return;
    await rememberRole(me);
    if (!booted && state.role) launchProfile = {token, role:state.role, at:Date.now()};
  } catch(e) {
    if(e instanceof AuthError && e.status===401 && token && token===await getToken()){
      await clearToken();clearWhoAmI();
      if(booted)router.replace('/login');
    }
    // Offline sessions retain the account-scoped cache.
  } finally {
    refreshing = false;
  }
}

/** Forget the signed-in user (call on log out so the next account does not inherit the role). */
export function clearWhoAmI(): void {
  launchProfile=undefined;
  bootstrap=undefined;
  loadedFromCache = false;
  // Session teardown already awaited SecureStore cleanup.
  set({ role: undefined, name: '', email: '', ready: false });
}

export function useWhoAmI(): WhoAmI {
  useEffect(() => {
    void bootstrapRole();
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

export async function rememberRole(me:Awaited<ReturnType<typeof fetchMe>>){
  // A profile fetched for a previous account must never be stored or shown for the one now signed in.
  if (!(await belongsToSignedInAccount(me.email))) return;
  await SecureStore.setItemAsync(PROFILE_CACHE_KEY, JSON.stringify(me));
  set(fromMe(me));
}
