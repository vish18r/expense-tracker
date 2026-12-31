import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { space } from '../ui/designTokens';
import {useAnimationsOn} from '../ui/useMotionOn';
import {MOTION} from '../motion';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { exitAccount } from './confirmLogout';
import { useSyncStatus } from '../useSyncStatus';
import { useStyles, useTheme } from '../themeMode';
import { fonts, type Palette } from '../theme';

const plural = (n: number) => `change${n === 1 ? '' : 's'}`;

/**
 * Banner for unsynced local changes. It only says "Offline" when the last request never got an HTTP
 * answer; a server error or a rejected login gets its own wording, so it never calls a reachable
 * server "offline".
 */
export default function OfflineBanner() {
  const animate=useAnimationsOn();
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const { state, pendingCount, reason } = useSyncStatus();
  const insets = useSafeAreaInsets();

  let text: string | null = null;
  let icon: 'cloud-offline-outline' | 'alert-circle-outline' | 'lock-closed-outline' = 'cloud-offline-outline';
  if (state === 'auth') {
    text = 'Session expired. Tap to log in again';
    icon = 'lock-closed-outline';
  } else if (pendingCount > 0 && state === 'offline') {
    text = `Offline, ${pendingCount} ${plural(pendingCount)} waiting`;
  } else if (pendingCount > 0 && state === 'error') {
    text = `Sync problem${reason ? ` (${reason})` : ''}, ${pendingCount} ${plural(pendingCount)} waiting`;
    icon = 'alert-circle-outline';
  }
  if (!text) return null;

  const body = (
    <Animated.View
      entering={animate?FadeInUp.duration(MOTION.base):undefined}
      exiting={animate?FadeOutUp.duration(MOTION.fast):undefined}
      style={[styles.wrap, { paddingTop: insets.top + 8 }]}
      accessibilityRole="alert"
    >
      <View style={styles.banner}>
        <View style={styles.iconWrap}>
          <Ionicons name={icon} size={18} color={colors.warning} />
        </View>
        <Text style={styles.text}>{text}</Text>
      </View>
    </Animated.View>
  );

  if (state === 'auth') {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Session expired. Log in again"
        onPress={async () => {
          await exitAccount();
        }}
      >
        {body}
      </Pressable>
    );
  }
  return body;
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  wrap: { paddingHorizontal: space.sm, paddingBottom: space.xs },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: space.xs,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.card,
  },
  iconWrap: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, color: colors.textPrimary, fontWeight: fonts.medium, fontSize: typeScale.caption },
});
