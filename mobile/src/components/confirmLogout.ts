import { Alert } from 'react-native';
import { router } from 'expo-router';
import { clearToken } from '../api/client';
import { clearWhoAmI } from '../useRole';

export function confirmLogout(onClose: () => void) {
  Alert.alert('Log out', 'Do you want to log out?', [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Log out',
      style: 'destructive',
      onPress: async () => {
        await import('../api/authedRequest').then(api=>api.authedRequest('/api/auth/logout',{method:'POST'})).catch(()=>{});
        await clearToken();
        clearWhoAmI();
        onClose();
        router.replace('/login');
      },
    },
  ]);
}
