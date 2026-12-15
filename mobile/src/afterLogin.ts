import { getMustChangePassword } from './api/client';
import { countLocalTransactions, getLastSyncedAt } from './db';

/** Where to go once a session exists: password change first, then restore on a fresh install, else Home. */
export async function nextRouteAfterLogin(): Promise<'/set-password' | '/restore' | '/home'> {
  if (await getMustChangePassword()) return '/set-password';
  const fresh = (await countLocalTransactions()) === 0 && (await getLastSyncedAt()) === null;
  return fresh ? '/restore' : '/home';
}
