import {rememberRole,takeLaunchProfile} from './useRole';
import * as SecureStore from 'expo-secure-store';
import { fetchMe, getMustChangePassword, AuthError, clearToken } from './api/client';
import { countLocalTransactions, getLastSyncedAt } from './db';

/** Where to go once a session exists: password change first, then restore on a fresh install, else Home. */
export async function nextRouteAfterLogin(launchToken?:string): Promise<'/khata' | '/login' | '/set-password' | '/restore' | '/home'> {
  if (await getMustChangePassword()) return '/set-password';
  try {
    const profile = launchToken && takeLaunchProfile(launchToken);
    const me = profile || await fetchMe();
    if ('id' in me) await rememberRole(me);
    if(me.role==='GENERAL_USER')return '/khata';
  } catch(e) {
    if(e instanceof AuthError){await clearToken();return '/login';}
    const cached=await SecureStore.getItemAsync('profile_cache_v1');
    if(cached && JSON.parse(cached).role==='GENERAL_USER')return '/khata';
    if(!cached)return '/login';
  }
  const fresh = (await countLocalTransactions()) === 0 && (await getLastSyncedAt()) === null;
  return fresh ? '/restore' : '/home';
}
