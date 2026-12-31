import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { space } from '../ui/designTokens';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { usePathname } from 'expo-router';
import * as LocalAuthentication from 'expo-local-authentication';
import { getBiometricLock } from '../api/profile';
import { isLoggedIn } from '../api/client';
import Button from './Button';
import { useStyles } from '../themeMode';
import type { Palette } from '../theme';
import { APP_NAME } from '../brand';

const GRACE_MS = 30_000;
const PUBLIC_PATHS = ['/onboarding', '/login', '/signup', '/verify', '/forgot'];

// Full-screen cover shown while the app lock is engaged. Does nothing unless the
// saved Security setting is on and the user is logged in.
export default function AppLockGate() {
  const styles = useStyles(makeStyles);
  const [locked, setLocked] = useState(false);
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  pathRef.current = pathname;
  const backgroundedAt = useRef<number | null>(null);
  const authenticating = useRef(false);

  const unlock = useCallback(async () => {
    if (authenticating.current) return;
    authenticating.current = true;
    try {
      const hasHw = await LocalAuthentication.hasHardwareAsync();
      const enrolled = hasHw && (await LocalAuthentication.isEnrolledAsync());
      if (!enrolled) {
        // Same check the profile toggle uses: no usable lock on this device, so fail open.
        setLocked(false);
        return;
      }
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: `Unlock ${APP_NAME}`,
        disableDeviceFallback: false, // allow device passcode
      });
      if (res.success) setLocked(false);
    } catch {
      setLocked(false);
    } finally {
      authenticating.current = false;
    }
  }, []);

  const lockIfNeeded = useCallback(async () => {
    try {
      if (PUBLIC_PATHS.includes(pathRef.current)) return;
      const [on, loggedIn] = await Promise.all([getBiometricLock(), isLoggedIn()]);
      if (!on || !loggedIn) return;
      setLocked(true);
      unlock();
    } catch {
      // Never block the app if the setting can't be read.
    }
  }, [unlock]);

  // On app start.
  useEffect(() => {
    lockIfNeeded();
  }, [lockIfNeeded]);

  // On return from background after the grace period.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        backgroundedAt.current = Date.now();
      } else if (state === 'active') {
        const at = backgroundedAt.current;
        backgroundedAt.current = null;
        if (at !== null && Date.now() - at >= GRACE_MS) lockIfNeeded();
      }
    });
    return () => sub.remove();
  }, [lockIfNeeded]);

  if (!locked) return null;
  return (
    <View style={styles.cover}>
      <Text style={styles.title}>App locked</Text>
      <Button label="Unlock" onPress={unlock} style={styles.button} />
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  cover: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    elevation: 1000,
  },
  title: { fontSize: typeScale.heading, fontWeight: '600', color: colors.textPrimary, marginBottom: space.md },
  button: { maxWidth: 280 },
});
