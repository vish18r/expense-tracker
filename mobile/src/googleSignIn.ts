import { GoogleSignin } from '@react-native-google-signin/google-signin';

/** Public OAuth Web client ID (not a secret). The Android client is matched automatically by package name + SHA-1. */
const WEB_CLIENT_ID = '282855869723-m16qauec254tb49ps6qlam3jupa6dasf.apps.googleusercontent.com';

/**
 * Public Android OAuth client ID (package com.nextenti.expensetracker + signing SHA-1). Kept for reference only:
 * the Google library has no option for it. Android finds this client by package name and SHA-1 automatically.
 */
export const ANDROID_CLIENT_ID = '282855869723-sgc53an2q53d3mq1n1c4mfran7p1e0hu.apps.googleusercontent.com';

let configured = false;

/** Opens the Google account picker and returns a Google ID token, or null when the user cancels. */
export async function getGoogleIdToken(): Promise<string | null> {
  if (!configured) {
    GoogleSignin.configure({ webClientId: WEB_CLIENT_ID });
    configured = true;
  }
  await GoogleSignin.hasPlayServices();
  const response = await GoogleSignin.signIn();
  if (response.type !== 'success') return null;
  // Forget the cached account so the picker shows again next time.
  const idToken = response.data.idToken;
  await GoogleSignin.signOut().catch(() => {});
  return idToken;
}
