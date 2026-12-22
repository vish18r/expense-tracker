import {memberDestination} from '../memberBook';
import {bootstrapRole} from '../useRole';
import {refreshWhoAmI,useRole} from '../useRole';
import { useEffect, useRef, useState } from 'react';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useAnimationsOn } from '../ui/useMotionOn';
import { loadReduceAnimations } from '../motionPrefs';
import { router, Stack, ThemeProvider, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as NavigationBar from 'expo-navigation-bar';
import { Platform, useWindowDimensions } from 'react-native';
import { MOTION } from '../motion';
import { standardEasing } from '../ui/useMotion';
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
import { navigationThemeFor } from '../theme';
import { ThemeProvider as AppThemeProvider, useThemeMode, useTheme } from '../themeMode';

export default function RootLayout() {
  return (
    <AppThemeProvider>
      <ThemedRoot />
    </AppThemeProvider>
  );
}

function ThemedRoot() {
  const palette = useTheme();
  const { resolvedDark, ready } = useThemeMode();
  const role=useRole();
  const [checked,check]=useState(false);
  const path=usePathname();
  const member=role==='GENERAL_USER';
  useEffect(()=>{void bootstrapRole().finally(()=>check(true))},[]);
  useEffect(()=>{
    const redirect=memberDestination(path,role);
    if(checked && ready && redirect)router.replace(redirect);
  },[checked,role,path,ready]);
  useEffect(()=>{
    if(!role)return;
    const timer=setInterval(()=>void refreshWhoAmI(),30000);
    return ()=>clearInterval(timer);
  },[role]);
  // Falls back to the system font automatically if Poppins fails to load (fontsLoaded stays false).
  const [fontsLoaded] = useFonts({
    Poppins_400Regular,
    Poppins_500Medium,
    Poppins_600SemiBold,
    Poppins_700Bold,
  });

  // Android navigation bar: icons follow the mode (dark icons on light, light icons on dark).
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    NavigationBar.setStyle(resolvedDark ? 'light' : 'dark');
  }, [resolvedDark]);

  // Tapping the daily reminder notification opens the add-entry screen.
  useEffect(() => {
    if(member||!checked)return;
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      if (response.notification.request.identifier === DAILY_REMINDER_IDENTIFIER) {
        router.push('/add');
      }
    });
    return () => subscription.remove();
  }, [member,checked]);

  // Circular reveal on a theme change: the new background grows out from the top-right corner.
  // Instant when animations are off.
  const reduceMotion = !useAnimationsOn();
  const { width: winW, height: winH } = useWindowDimensions();
  const lastBackground = useRef(palette.background);
  const reveal = useSharedValue(0);
  const revealOn = useSharedValue(0);
  useEffect(() => {
    if (lastBackground.current === palette.background) return;
    lastBackground.current = palette.background;
    if (reduceMotion) return;
    reveal.value = 0.001;
    revealOn.value = 1;
    reveal.value = withTiming(1, { duration: MOTION.slow, easing: standardEasing }, (finished) => {
      if (finished) revealOn.value = 0;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [palette.background, reduceMotion]);
  const revealRadius = Math.hypot(winW, winH);
  const revealStyle = useAnimatedStyle(() => ({ opacity: revealOn.value, transform: [{ scale: reveal.value }] }));

  // Load the saved "Reduce animations" choice once at start.
  useEffect(() => {
    void loadReduceAnimations();
  }, []);

  // Wait for the saved theme before the first frame, so dark mode never flashes white.
  if (!ready||!checked) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: palette.background }}>
    <ThemeProvider value={navigationThemeFor(palette)}>
    <FontLoadedContext.Provider value={fontsLoaded}>
      <StatusBar style={resolvedDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerTintColor: palette.primaryButton,
          headerTitleStyle: { color: palette.textPrimary },
          contentStyle: { backgroundColor: palette.background },
          animation: 'slide_from_right',
          animationDuration: 250,
        }}
      >
        <Stack.Protected guard={!member}>
        <Stack.Screen name="index" options={{ headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="login" options={{ title: 'Log in', headerShown: false, animation: 'fade_from_bottom' }} />
        <Stack.Screen name="signup" options={{ title: 'Sign up', headerShown: false, animation: 'fade_from_bottom' }} />
        <Stack.Screen name="verify" options={{ title: 'Verify email', headerShown: false, animation: 'fade_from_bottom' }} />
        <Stack.Screen name="forgot" options={{ title: 'Forgot password', headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="set-password" options={{ headerShown: false, gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="users/[id]" options={{headerShown:false,animation:'slide_from_right'}}/>
        <Stack.Screen name="admins/[id]" options={{headerShown:false,animation:'slide_from_right'}}/>
        <Stack.Screen name="shop-dashboard" options={{headerShown:false}}/>
        <Stack.Screen name="shop-profile" options={{headerShown:false}}/>
        <Stack.Screen name="baki-tracker" options={{headerShown:false}}/>
        <Stack.Screen name="users" options={{headerShown:false}}/>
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
        <Stack.Screen name="design-preview" options={{ title: 'Design preview' }} />
        <Stack.Screen name="search" options={{headerShown:false}}/>
        <Stack.Screen name="admin-daily" options={{headerShown:false}}/>
        <Stack.Screen name="admin" options={{ headerShown: false }} />
        <Stack.Screen name="admin-ledger" options={{ headerShown: false }} />
        <Stack.Screen name="admin-summary" options={{ headerShown: false }} />
        <Stack.Screen name="admin-users" options={{ headerShown: false }} />
        <Stack.Screen name="admin-audit" options={{ headerShown: false }} />
        <Stack.Screen name="restore" options={{ headerShown: false, gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="daily-income" options={{headerShown:false}}/>
        <Stack.Screen name="admin-income" options={{headerShown:false}}/>
        <Stack.Screen name="daily-collection" options={{ headerShown: false }} />
        <Stack.Screen name="delete-account" options={{ title: 'Delete account' }} />
        <Stack.Screen name="capture-health" options={{ headerShown: false }} />
        <Stack.Screen name="capture-debug" options={{ headerShown: false }} />
        <Stack.Screen name="import-sms" options={{ title: 'Messages', headerLeft: () => <HamburgerButton /> }} />
        <Stack.Screen name="import-notifications" options={{ title: 'Captured payments' }} />
        </Stack.Protected>
        <Stack.Screen name="khata" options={{headerShown:false,gestureEnabled:!member}}/>
      </Stack>
      {!member&&<SideMenuHost />}
      <AppLockGate />
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            left: winW - revealRadius,
            top: -revealRadius,
            width: 2 * revealRadius,
            height: 2 * revealRadius,
            borderRadius: revealRadius,
            backgroundColor: palette.background,
          },
          revealStyle,
        ]}
      />
    </FontLoadedContext.Provider>
    </ThemeProvider>
    </GestureHandlerRootView>
  );
}
