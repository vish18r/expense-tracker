import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { refreshPendingCount } from '../sync';
import { colors } from '../theme/colors';
import { useSyncStatus } from '../useSyncStatus';

/** Small label: "Offline, N changes waiting" / "Syncing..." / "Synced". */
export default function SyncStatusLabel() {
  const s = useSyncStatus();
  useEffect(() => {
    void refreshPendingCount();
  }, []);

  let text: string | null = null;
  let tone: 'warn' | 'ok' | 'muted' = 'muted';
  if (s.state === 'syncing') text = 'Syncing...';
  else if (s.state === 'offline' || s.state === 'error') {
    const n = s.pendingCount;
    text = s.state === 'offline' ? `Offline, ${n} change${n === 1 ? '' : 's'} waiting` : `Sync problem, ${n} change${n === 1 ? '' : 's'} waiting`;
    tone = 'warn';
  } else if (s.pendingCount > 0) {
    text = `${s.pendingCount} change${s.pendingCount === 1 ? '' : 's'} waiting`;
    tone = 'warn';
  } else if (s.state === 'synced') {
    text = 'Synced';
    tone = 'ok';
  }
  if (!text) return null;

  return (
    <View style={styles.wrap} accessibilityRole="text" accessibilityLiveRegion="polite">
      <View style={[styles.dot, tone === 'warn' ? styles.warn : tone === 'ok' ? styles.ok : styles.muted]} />
      <Text style={styles.text}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', paddingVertical: 4, paddingHorizontal: 4 },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
  warn: { backgroundColor: '#E0A100' },
  ok: { backgroundColor: colors.incomeGreen },
  muted: { backgroundColor: colors.textSecondary },
  text: { fontSize: 12, color: colors.textSecondary },
});
