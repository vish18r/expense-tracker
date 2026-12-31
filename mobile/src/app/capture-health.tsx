import {scale as typeScale} from '../typography';
import AppSwitch from '../ui/AppSwitch';
import { space } from '../ui/designTokens';
import { AppText as Text } from '../ui/AppText';
import { withScreen, ScreenHeader } from '../ui/Screen';
import {Highlight} from '../components/SearchBar';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, Share, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getCaptureHealth, isSeenPackagesOn, setSeenPackagesOn } from '../captureHealthStore';
import type { CounterSummary } from '../captureCounters';
import { clearTrace, readTrace } from '../captureTrace';
import { useStyles, useTheme } from '../themeMode';
import { fonts, type Palette } from '../theme';
import PressableScale from '../ui/PressableScale';

const when = (t: number | null) => (t === null ? 'never' : new Date(t).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }));

function Row({ label, value,query }: {query:string; label: string; value: string | number }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.row}>
      <Text style={styles.label}><Highlight query={query} text={label}/></Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

/** Counters only: no names, amounts or notification text are shown or stored here. */
function CaptureHealthScreen() {
  const query = '';
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const [summary, setSummary] = useState<CounterSummary | null>(null);
  const [packages, setPackages] = useState<{ pkg: string; count: number }[]>([]);
  const [seenOn, setSeenOn] = useState(isSeenPackagesOn());
  const [trace, setTrace] = useState<string[]>([]);

  const load = useCallback(async () => {
    const h = await getCaptureHealth();
    setSummary(h.summary);
    setPackages(h.packages);
    setSeenOn(isSeenPackagesOn());
    setTrace(await readTrace());
  }, []);

  const shareTrace = async () => {
    try {
      await Share.share({ title: 'Capture trace', message: trace.length ? trace.join('\n') : 'No steps recorded yet.' });
    } catch {
      Alert.alert('Could not share', 'Try again.');
    }
  };

  const resetTrace = async () => {
    await clearTrace();
    setTrace([]);
  };

  useFocusEffect(
    useCallback(() => {
      load().catch(() => {});
    }, [load]),
  );

  const toggleSeen = (on: boolean) => {
    setSeenPackagesOn(on);
    setSeenOn(on);
    load().catch(() => {});
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      <ScreenHeader style={styles.header}>
        <PressableScale accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.navBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </PressableScale>
        <Text style={styles.title}>Capture health</Text>
        <View style={styles.navBtn} />
      </ScreenHeader>

      <ScrollView contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: insets.bottom + 24 }}>
        <Text style={styles.note}>
          The phone doesn't tell the app when the listener connects, so this shows when a notification last arrived and
          when the background task last ran.
        </Text>

        {summary ? (
          <>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Last 24 hours</Text>
              <Row query={query} label="Notifications seen (all apps)" value={summary.seen} />
              <Row query={query} label="From Paytm for Business" value={summary.seenPaytm} />
              <Row query={query} label="Parsed successfully" value={summary.parsedOk} />
              <Row query={query} label="Parse failed (dropped)" value={summary.parseFailed} />
              {Object.entries(summary.failReasons).map(([code, n]) => (
                <Row query={query} key={code} label={`  reason: ${code}`} value={n} />
              ))}
              <Row query={query} label="Saved to Daily collection" value={summary.saved} />
              <Row query={query} label="Skipped as duplicates" value={summary.duplicate} />
            </View>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Timing</Text>
              <Row query={query} label="Last notification seen" value={when(summary.lastSeenAt)} />
              <Row query={query} label="Last saved" value={when(summary.lastSavedAt)} />
              <Row query={query} label="Last background run" value={when(summary.lastHeadlessAt)} />
            </View>
          </>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Capture steps (latest last)</Text>
          <Text style={styles.note}>Step names, package names and error types only. No names or amounts.</Text>
          {trace.length === 0 ? (
            <Text style={styles.note}>No steps recorded yet.</Text>
          ) : (
            trace.slice(-40).map((line, i) => (
              <Text key={`${i}-${line}`} style={styles.traceLine}><Highlight query={query} text={line}/></Text>
            ))
          )}
          <View style={styles.traceButtons}>
            <PressableScale accessibilityRole="button" onPress={() => void shareTrace()} style={styles.traceBtn}>
              <Text style={styles.traceBtnText}>Share steps</Text>
            </PressableScale>
            <PressableScale accessibilityRole="button" onPress={() => void resetTrace()} style={styles.traceBtn}>
              <Text style={styles.traceBtnText}>Clear</Text>
            </PressableScale>
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.switchRow}>
            <Text style={styles.cardTitle}>Show apps that send notifications</Text>
            <AppSwitch
              value={seenOn}
              onValueChange={toggleSeen}
              accessibilityLabel="Show apps that send notifications"
              trackColor={{ true: colors.primary }}
            />
          </View>
          <Text style={styles.note}>Off by default. Shows package names and counts only, and turns off after 24 hours.</Text>
          {seenOn ? (
            packages.length === 0 ? (
              <Text style={styles.note}>No notifications yet.</Text>
            ) : (
              packages.map((p) => <Row query={query} key={p.pkg} label={p.pkg} value={p.count} />)
            )
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: space.xs },
  navBtn: { width: 44, height: 44, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: typeScale.heading, fontWeight: fonts.semiBold, color: colors.textPrimary },
  note: { fontSize: typeScale.caption, color: colors.textSecondary, lineHeight: 20 },
  card: { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, padding: space.sm, gap: space.xs },
  cardTitle: { fontSize: typeScale.heading, fontWeight: fonts.semiBold, color: colors.textPrimary, flexShrink: 1 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, minHeight: 32 },
  label: { fontSize: typeScale.caption, color: colors.textSecondary, flexShrink: 1 },
  value: { fontSize: typeScale.caption, color: colors.textPrimary, fontWeight: fonts.semiBold, textAlign: 'right' },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  traceLine: { fontSize: typeScale.caption, color: colors.textPrimary, fontVariant: ['tabular-nums'] },
  traceButtons: { flexDirection: 'row', gap: 12, marginTop: space.xs },
  traceBtn: { flex: 1, minHeight: 48, borderRadius: 16, backgroundColor: colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  traceBtnText: { color: colors.primary, fontWeight: fonts.semiBold },
});

export default withScreen(CaptureHealthScreen);
