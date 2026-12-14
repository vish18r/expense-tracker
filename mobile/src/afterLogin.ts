import { getMustChangePassword } from './api/client';

/** Where to go once a session exists: the first-login password screen comes before anything else. */
export async function nextRouteAfterLogin(): Promise<'/set-password' | '/home'> {
  return (await getMustChangePassword()) ? '/set-password' : '/home';
}
