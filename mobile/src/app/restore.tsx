import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { countLocalTransactions, getLastSyncedAt } from '../db';
import { syncNow } from '../sync';
import { getSyncSnapshot } from '../syncStatus';
import { colors } from '../theme/colors';

export default function RestoreScreen() {
  const [count, setCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const poll = setInterval(() => {
      countLocalTransactions().then((n) => !cancelled && setCount(n)).catch(() => {});
    }, 400);

    const restore = async () => {
      setError(null);
      await syncNow().catch(() => {});
      const synced = await getLastSyncedAt().catch(() => null);
      const reason = getSyncSnapshot().reason;
      clearInterval(poll);
      if (cancelled) return;
      if (synced) {
        router.replace('/home');
      } else {
        setError(reason ? `Couldn't restore your data: ${reason}. Tap Try again.` : "Couldn't restore your data. Check your connection and try again.");
      }
    };
    restore();

    return () => {
      cancelled = true;
      clearInterval(poll);
    };
  }, []);

  return (
    <View style={styles.screen}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={styles.title}>Restoring your data...</Text>
      <Text style={styles.count}>{count} entries restored so far</Text>
      {error ? (
        <View style={styles.box}>
          <Text style={styles.error}>{error}</Text>
          <Pressable accessibilityRole="button" onPress={() => router.replace('/restore')} style={styles.button}>
            <Text style={styles.buttonText}>Try again</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.replace('/home')} style={styles.later}>
            <Text style={styles.laterText}>Continue without restoring</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.screenBg, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  title: { fontSize: 18, fontWeight: '700', color: colors.textPrimary, marginTop: 16 },
  count: { fontSize: 14, color: colors.textSecondary },
  box: { alignSelf: 'stretch', gap: 10, marginTop: 16 },
  error: { color: colors.expenseRed, textAlign: 'center', fontSize: 14 },
  button: { minHeight: 48, borderRadius: 24, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: colors.white, fontWeight: '700' },
  later: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  laterText: { color: colors.textSecondary },
});
