import { useEffect } from 'react';
import { router, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as NavigationBar from 'expo-navigation-bar';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as Notifications from 'expo-notifications';
import { useFonts } from '@expo-google-fonts/poppins/useFonts';
import {
  Poppins_400Regular,
  Poppins_500Medium,
  Poppins_600SemiBold,
  Poppins_700Bold,
} from '@expo-google-fonts/poppins';
import { FontLoadedContext } from '../theme/FontContext';
import { DAILY_REMINDER_IDENTIFIER } from '../reminders';
import AppLockGate from '../components/AppLockGate';
import SideMenuHost from '../components/SideMenuHost';
import HamburgerButton from '../components/HamburgerButton';
import { colors, navigationTheme } from '../theme';

export default function RootLayout() {
  // Falls back to the system font automatically if Poppins fails to load (fontsLoaded stays false).
  const [fontsLoaded] = useFonts({
    Poppins_400Regular,
    Poppins_500Medium,
    Poppins_600SemiBold,
    Poppins_700Bold,
  });

  // Android navigation bar: dark icons. Edge-to-edge draws it over the white root view, so it stays white.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    NavigationBar.setStyle('dark');
  }, []);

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
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.background }}>
    <ThemeProvider value={navigationTheme}>
    <FontLoadedContext.Provider value={fontsLoaded}>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTintColor: colors.primaryButton,
          headerTitleStyle: { color: colors.textPrimary },
          contentStyle: { backgroundColor: colors.background },
          animation: 'slide_from_right',
          animationDuration: 250,
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="login" options={{ title: 'Log in', headerShown: false, animation: 'fade_from_bottom' }} />
        <Stack.Screen name="signup" options={{ title: 'Sign up', headerShown: false, animation: 'fade_from_bottom' }} />
        <Stack.Screen name="verify" options={{ title: 'Verify email', headerShown: false, animation: 'fade_from_bottom' }} />
        <Stack.Screen name="forgot" options={{ title: 'Forgot password', headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="add" options={{ headerShown: false, presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="success" options={{ headerShown: false, animation: 'fade', gestureEnabled: false }} />
        <Stack.Screen name="daily-collection-all" options={{ headerShown: false, animation: 'slide_from_right' }} />
        <Stack.Screen name="transactions" options={{ headerShown: false }} />
        <Stack.Screen name="scan-receipt" options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade' }} />
        <Stack.Screen name="notifications" options={{ headerShown: false }} />
        <Stack.Screen name="ai-chat" options={{ headerShown: false, presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="permissions" options={{ headerShown: false, presentation: 'modal', animation: 'slide_from_bottom', gestureEnabled: false }} />
        <Stack.Screen name="transaction-details" options={{ headerShown: false }} />
        <Stack.Screen name="budget-planner" options={{ headerShown: false }} />
        <Stack.Screen name="savings-goals" options={{ headerShown: false }} />
        <Stack.Screen name="categories" options={{ title: 'Categories', headerLeft: () => <HamburgerButton /> }} />
        <Stack.Screen name="settings" options={{ title: 'Settings', headerLeft: () => <HamburgerButton /> }} />
        <Stack.Screen name="admin" options={{ headerShown: false }} />
        <Stack.Screen name="admin-ledger" options={{ headerShown: false }} />
        <Stack.Screen name="admin-summary" options={{ headerShown: false }} />
        <Stack.Screen name="admin-users" options={{ headerShown: false }} />
        <Stack.Screen name="admin-audit" options={{ headerShown: false }} />
        <Stack.Screen name="restore" options={{ headerShown: false, gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="set-password" options={{ headerShown: false, gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="daily-collection" options={{ headerShown: false }} />
        <Stack.Screen name="delete-account" options={{ title: 'Delete account' }} />
        <Stack.Screen name="capture-health" options={{ headerShown: false }} />
        <Stack.Screen name="capture-debug" options={{ headerShown: false }} />
        <Stack.Screen name="import-sms" options={{ title: 'Import from message', headerLeft: () => <HamburgerButton /> }} />
        <Stack.Screen name="import-notifications" options={{ title: 'Captured payments' }} />
      </Stack>
      <SideMenuHost />
      <AppLockGate />
    </FontLoadedContext.Provider>
    </ThemeProvider>
    </GestureHandlerRootView>
  );
}
