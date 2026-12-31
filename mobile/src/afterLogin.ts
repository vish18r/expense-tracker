import {rememberRole,takeLaunchProfile} from './useRole';
import * as SecureStore from 'expo-secure-store';
import { belongsToSignedInAccount, fetchMe, getMustChangePassword, getToken, AuthError, clearToken } from './api/client';
import { countLocalTransactions, getLastSyncedAt } from './db';

/** Where to go once a session exists: password change first, then restore on a fresh install, else Home. */
export async function nextRouteAfterLogin(launchToken?:string): Promise<'/' | '/khata' | '/login' | '/set-password' | '/restore' | '/home'> {
  if (await getMustChangePassword()) return '/set-password';
  const token=launchToken??await getToken();
  if(!token)return '/login';
  try {
    const profile = launchToken && takeLaunchProfile(launchToken);
    const me = profile || await fetchMe();
    if ('id' in me) await rememberRole(me);
    if(me.role==='GENERAL_USER')return '/khata';
  } catch(e) {
    if(token!==await getToken())return '/';
    if(e instanceof AuthError){await clearToken();return '/login';}
    const cached=await SecureStore.getItemAsync('profile_cache_v1');
    let profile;
    try {profile=cached?JSON.parse(cached):null;} catch {profile=null;}
    if(!profile || !await belongsToSignedInAccount(profile.email)){
      // No trusted offline profile yet. Stay at the launch gate for a retry.
      if(launchToken)throw e;
      return '/';
    }
    if(profile.role==='GENERAL_USER')return '/khata';
  }
  const fresh = (await countLocalTransactions()) === 0 && (await getLastSyncedAt()) === null;
  return fresh ? '/restore' : '/home';
}
