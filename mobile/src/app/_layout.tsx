import { useEffect } from 'react';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { useFonts } from '@expo-google-fonts/poppins/useFonts';
import {
  Poppins_400Regular,
  Poppins_500Medium,
  Poppins_600SemiBold,
  Poppins_700Bold,
} from '@expo-google-fonts/poppins';
import { FontLoadedContext } from '../theme/FontContext';
import { AppHeaderLeft, AppHeaderRight, AppHeaderTitle } from '../components/AppHeader';
import { DAILY_REMINDER_IDENTIFIER } from '../reminders';

export default function RootLayout() {
  // Falls back to the system font automatically if Poppins fails to load (fontsLoaded stays false).
  const [fontsLoaded] = useFonts({
    Poppins_400Regular,
    Poppins_500Medium,
    Poppins_600SemiBold,
    Poppins_700Bold,
  });

  // Tapping the daily reminder notification opens the add-entry screen.
  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      if (response.notification.request.identifier === DAILY_REMINDER_IDENTIFIER) {
        router.push('/add');
      }
    });
    return () => subscription.remove();
  }, []);

  return (
    <FontLoadedContext.Provider value={fontsLoaded}>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTintColor: '#1f6feb',
          headerTitleStyle: { color: '#111' },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="login" options={{ title: 'Log in', headerShown: false, animation: 'fade_from_bottom' }} />
        <Stack.Screen name="signup" options={{ title: 'Sign up', headerShown: false, animation: 'fade_from_bottom' }} />
        <Stack.Screen name="verify" options={{ title: 'Verify email', headerShown: false, animation: 'fade_from_bottom' }} />
        <Stack.Screen name="forgot" options={{ title: 'Forgot password', headerShown: false, animation: 'fade' }} />
        <Stack.Screen
          name="home"
          options={{
            headerTitle: AppHeaderTitle,
            headerLeft: AppHeaderLeft,
            headerRight: AppHeaderRight,
            animation: 'fade',
          }}
        />
        <Stack.Screen name="add" options={{ title: 'Add entry', presentation: 'modal' }} />
        <Stack.Screen name="transaction-details" options={{ headerShown: false }} />
        <Stack.Screen name="categories" options={{ title: 'Categories' }} />
        <Stack.Screen
          name="dashboard"
          options={{
            headerTitle: AppHeaderTitle,
            headerLeft: AppHeaderLeft,
            headerRight: AppHeaderRight,
            animation: 'fade',
          }}
        />
        <Stack.Screen name="profile" options={{ title: 'View Profile' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="import-sms" options={{ title: 'Import from SMS' }} />
        <Stack.Screen name="import-notifications" options={{ title: 'Captured payments' }} />
      </Stack>
    </FontLoadedContext.Provider>
  );
}
