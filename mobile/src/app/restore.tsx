import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { space } from '../ui/designTokens';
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
  const [attempt, setAttempt] = useState(0);
  const [count, setCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let reading = false;
    const poll = setInterval(() => {
      if (reading) return;
      reading = true;
      countLocalTransactions().then((n) => {
        if (!cancelled) setCount(n);
      }).catch(() => {}).finally(() => { reading = false; });
    }, 1000);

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
  }, [attempt]);

  return (
    <View style={styles.screen}>
      {!error && <ActivityIndicator size="large" color={colors.primary} />}
      <Text style={styles.title}>{error ? 'Restore interrupted' : 'Restoring your data...'}</Text>
      <Text style={styles.count}>{count} entries restored so far</Text>
      {error ? (
        <View style={styles.box}>
          <Text style={styles.error}>{error}</Text>
          <Button label="Try again" onPress={() => setAttempt(n => n + 1)} variant="solid" />
          <Button label="Continue without restoring" onPress={() => router.replace('/home')} variant="ghost" />
        </View>
      ) : null}
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', padding: space.md, gap: space.sm },
  title: { fontSize: typeScale.heading, fontWeight: fonts.semiBold, color: colors.textPrimary, marginTop: space.sm },
  count: { fontSize: typeScale.body, color: colors.textSecondary },
  box: { alignSelf: 'stretch', gap: 12, marginTop: space.md },
  error: { color: colors.expense, textAlign: 'center', fontSize: typeScale.body, lineHeight: 20 },
});

export default withScreen(RestoreScreen, { top:true, bottom:true });
