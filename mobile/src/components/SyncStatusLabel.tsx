import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { space } from '../ui/designTokens';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { exitAccount } from './confirmLogout';
import { refreshPendingCount } from '../sync';
import { useSyncStatus } from '../useSyncStatus';
import { useStyles } from '../themeMode';
import type { Palette } from '../theme';

const plural = (n: number) => `change${n === 1 ? '' : 's'}`;

/** Small label: "Syncing...", "Synced", "Offline, N changes waiting", "Sync problem (reason), N changes waiting" or "Session expired". */
export default function SyncStatusLabel({ warningsOnly = false }: { warningsOnly?: boolean }) {
  const styles = useStyles(makeStyles);
  const s = useSyncStatus();
  useEffect(() => {
    void refreshPendingCount();
  }, []);

  const n = s.pendingCount;
  let text: string | null = null;
  let tone: 'warn' | 'ok' | 'muted' = 'muted';
  if (s.state === 'syncing') text = 'Syncing...';
  else if (s.state === 'auth') {
    text = 'Session expired. Tap to log in again';
    tone = 'warn';
  } else if (s.state === 'offline') {
    text = `Offline, ${n} ${plural(n)} waiting`;
    tone = 'warn';
  } else if (s.state === 'error') {
    text = `Sync problem${s.reason ? ` (${s.reason})` : ''}, ${n} ${plural(n)} waiting`;
    tone = 'warn';
  } else if (n > 0) {
    text = `${n} ${plural(n)} waiting`;
    tone = 'warn';
  } else if (s.state === 'synced') {
    text = 'Synced';
    tone = 'ok';
  }
  if (!text || (warningsOnly && (tone !== 'warn'))) return null;

  const logInAgain = async () => {
    await exitAccount();
  };

  const content = (
    <>
      <View style={[styles.dot, tone === 'warn' ? styles.warn : tone === 'ok' ? styles.ok : styles.muted]} />
      <Text style={styles.text}>{text}</Text>
    </>
  );

  if (s.state === 'auth') {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel="Session expired. Log in again" onPress={logInAgain} style={[styles.wrap, styles.tap]}>
        {content}
      </Pressable>
    );
  }
  return (
    <View style={styles.wrap} accessibilityRole="text" accessibilityLiveRegion="polite">
      {content}
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', paddingVertical: space.xxs, paddingHorizontal: space.xxs },
  tap: { minHeight: 44 },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
  warn: { backgroundColor: colors.warning },
  ok: { backgroundColor: colors.incomeGreen },
  muted: { backgroundColor: colors.textSecondary },
  text: { fontSize: typeScale.caption, color: colors.textSecondary },
});
