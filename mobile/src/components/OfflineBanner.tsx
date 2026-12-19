import { Pressable, StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { clearToken } from '../api/client';
import { useSyncStatus } from '../useSyncStatus';
import { useStyles } from '../themeMode';
import type { Palette } from '../theme';

const plural = (n: number) => `change${n === 1 ? '' : 's'}`;

/**
 * Banner for unsynced local changes. It only says "Offline" when the last request never got an HTTP
 * answer; a server error or a rejected login gets its own wording, so it never calls a reachable
 * server "offline".
 */
export default function OfflineBanner() {
  const styles = useStyles(makeStyles);
  const { state, pendingCount, reason } = useSyncStatus();
  const insets = useSafeAreaInsets();

  let text: string | null = null;
  if (state === 'auth') text = 'Session expired. Tap to log in again';
  else if (pendingCount > 0 && state === 'offline') text = `Offline, ${pendingCount} ${plural(pendingCount)} waiting`;
  else if (pendingCount > 0 && state === 'error') {
    text = `Sync problem${reason ? ` (${reason})` : ''}, ${pendingCount} ${plural(pendingCount)} waiting`;
  }
  if (!text) return null;

  const body = (
    <Animated.View
      entering={FadeInUp.duration(250)}
      exiting={FadeOutUp.duration(200)}
      style={[styles.banner, { paddingTop: insets.top + 6 }]}
      accessibilityRole="alert"
    >
      <Text style={styles.text}>{text}</Text>
    </Animated.View>
  );

  if (state === 'auth') {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Session expired. Log in again"
        onPress={async () => {
          await clearToken();
          router.replace('/login');
        }}
      >
        {body}
      </Pressable>
    );
  }
  return body;
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  banner: { backgroundColor: colors.card, paddingBottom: 6, paddingHorizontal: 12, alignItems: 'center', minHeight: 44, justifyContent: 'center' },
  text: { color: colors.textPrimary, fontSize: 12, fontWeight: '600' },
});
