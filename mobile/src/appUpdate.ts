import { Alert } from 'react-native';
import * as Updates from 'expo-updates';

export async function promptForAppUpdate() {
  if (__DEV__ || !Updates.isEnabled) return;
  try {
    const check = await Updates.checkForUpdateAsync();
    if (!check.isAvailable) return;
    await Updates.fetchUpdateAsync();
    Alert.alert('Update ready', 'A new version of the app is ready. Restart now to use it.', [
      { text: 'Later', style: 'cancel' },
      { text: 'Restart', onPress: () => void Updates.reloadAsync() },
    ]);
  } catch {
    // Offline or update server unreachable: the app keeps running on the installed version.
  }
}
