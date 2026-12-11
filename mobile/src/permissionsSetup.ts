import * as SecureStore from 'expo-secure-store';

const KEY = 'permissions_prompted_v1';

export async function hasBeenPromptedForPermissions(): Promise<boolean> {
  return (await SecureStore.getItemAsync(KEY)) === '1';
}

export async function markPermissionsPrompted(): Promise<void> {
  await SecureStore.setItemAsync(KEY, '1');
}
