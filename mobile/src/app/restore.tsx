import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { withScreen } from '../ui/Screen';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import Button from '../components/Button';
import { countLocalTransactions, getLastSyncedAt } from '../db';
import { syncNow } from '../sync';
import { getSyncSnapshot } from '../syncStatus';
import { useStyles, useTheme } from '../themeMode';
import type { Palette } from '../theme';
import { fonts } from '../theme';

function RestoreScreen() {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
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
          <Button label="Try again" onPress={() => router.replace('/restore')} variant="solid" />
          <Button label="Continue without restoring" onPress={() => router.replace('/home')} variant="ghost" />
        </View>
      ) : null}
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
  title: { fontSize: typeScale.heading, fontWeight: fonts.semiBold, color: colors.textPrimary, marginTop: 16 },
  count: { fontSize: typeScale.body, color: colors.textSecondary },
  box: { alignSelf: 'stretch', gap: 12, marginTop: 24 },
  error: { color: colors.expense, textAlign: 'center', fontSize: typeScale.body, lineHeight: 20 },
});

export default withScreen(RestoreScreen, { top:true, bottom:true });
