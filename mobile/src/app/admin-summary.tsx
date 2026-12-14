import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AdminScreen, { ErrorNote } from '../components/admin/AdminScreen';
import { handleForbidden } from '../components/admin/adminFailure';
import PressableScale from '../ui/PressableScale';
import { fetchLedgerSummary } from '../api/ledger';
import { failureText } from '../api/authedRequest';
import { eventLabel, mergeTotals, monthDayKeys, netText } from '../adminQuery';
import { dayLabel, istDateKey, shiftDay } from '../collectionStats';
import { formatMoney, monthLabel, shiftMonth } from '../format';
import type { LedgerTotals } from '../adminTypes';
import { colors } from '../theme/colors';

type Mode = 'day' | 'month';
type Bar = { label: string; value: number };

export default function AdminSummaryScreen() {
  const today = istDateKey(Date.now());
  const [mode, setMode] = useState<Mode>('day');
  const [day, setDay] = useState(today);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [totals, setTotals] = useState<LedgerTotals | null>(null);
  const [bars, setBars] = useState<Bar[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ text: string; expired: boolean } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    if (mode === 'day') {
      const res = await fetchLedgerSummary(day);
      setLoading(false);
      if (res.kind === 'ok') {
        setTotals(res.data.totals);
        setBars((res.data.totals.byEventType ?? []).map((e) => ({ label: eventLabel(e.eventType), value: e.credits })));
        return;
      }
      if (handleForbidden(res)) return;
      setError({ text: failureText(res), expired: res.kind === 'expired' });
      return;
    }

    // Month view: one summary per day (the API summarises a single date), fetched a few at a time.
    const keys = monthDayKeys(month, today);
    const perDay: { key: string; totals: LedgerTotals }[] = [];
    for (let i = 0; i < keys.length; i += 6) {
      const batch = keys.slice(i, i + 6);
      const results = await Promise.all(batch.map((k) => fetchLedgerSummary(k)));
      for (let j = 0; j < results.length; j++) {
        const res = results[j];
        if (res.kind !== 'ok') {
          setLoading(false);
          if (handleForbidden(res)) return;
          setError({ text: failureText(res), expired: res.kind === 'expired' });
          return;
        }
        perDay.push({ key: batch[j], totals: res.data.totals });
      }
    }
    setLoading(false);
    setTotals(mergeTotals(perDay.map((d) => d.totals)));
    setBars(perDay.map((d) => ({ label: d.key.slice(8), value: d.totals.sales })));
  }, [mode, day, month, today]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const canGoNext = mode === 'day' ? day < today : month < today.slice(0, 7);
  const goPrev = () => (mode === 'day' ? setDay(shiftDay(day, -1)) : setMonth(shiftMonth(month, -1)));
  const goNext = () => canGoNext && (mode === 'day' ? setDay(shiftDay(day, 1)) : setMonth(shiftMonth(month, 1)));
  const title = mode === 'day' ? dayLabel(day) : monthLabel(month);
  const max = Math.max(1, ...bars.map((b) => b.value));

  return (
    <AdminScreen title="Summary">
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.toggle}>
          {(['day', 'month'] as Mode[]).map((m) => (
            <PressableScale key={m} accessibilityRole="button" accessibilityState={{ selected: mode === m }} onPress={() => setMode(m)} style={[styles.toggleBtn, mode === m && styles.toggleOn]}>
              <Text style={[styles.toggleText, mode === m && styles.toggleTextOn]}>{m === 'day' ? 'Daily' : 'Monthly'}</Text>
            </PressableScale>
          ))}
        </View>

        <View style={styles.nav}>
          <PressableScale accessibilityRole="button" accessibilityLabel="Previous" onPress={goPrev} style={styles.navBtn}>
            <Ionicons name="chevron-back" size={22} color={colors.textPrimary} />
          </PressableScale>
          <Text style={styles.navTitle}>{title}</Text>
          <PressableScale accessibilityRole="button" accessibilityLabel="Next" onPress={goNext} style={[styles.navBtn, !canGoNext && { opacity: 0.35 }]}>
            <Ionicons name="chevron-forward" size={22} color={colors.textPrimary} />
          </PressableScale>
        </View>

        {error ? <ErrorNote message={error.text} expired={error.expired} onRetry={load} /> : null}
        {loading && !totals ? <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} /> : null}

        {totals ? (
          <>
            <View style={styles.hero}>
              <Text style={styles.heroLabel}>{mode === 'day' ? 'Sales today' : 'Sales this month'} (UPI and cash)</Text>
              <Text style={styles.heroValue}>{formatMoney(totals.sales)}</Text>
              <View style={styles.heroRow}>
                <Mini label="Credits" value={formatMoney(totals.credits)} />
                <Mini label="Debits" value={formatMoney(totals.debits)} />
                <Mini label="Net" value={netText(totals.net)} />
                <Mini label="Payments" value={String(totals.paymentCount)} />
              </View>
            </View>

            {bars.length > 0 ? (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>{mode === 'day' ? 'Credits by type' : 'Sales by day'}</Text>
                <View style={styles.chart}>
                  {bars.map((b, i) => (
                    <View key={`${b.label}-${i}`} style={styles.barCol}>
                      <View style={[styles.bar, { height: Math.max(3, (b.value / max) * 110) }]} />
                      <Text style={styles.barLabel} numberOfLines={1}>
                        {b.label}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            <View style={styles.card}>
              <Text style={styles.cardTitle}>By event type</Text>
              {(totals.byEventType ?? []).length === 0 ? <Text style={styles.muted}>No entries.</Text> : null}
              {(totals.byEventType ?? []).map((e) => (
                <View key={e.eventType} style={styles.line}>
                  <Text style={styles.lineName}>
                    {eventLabel(e.eventType)} <Text style={styles.muted}>({e.count})</Text>
                  </Text>
                  <Text style={styles.lineValue}>
                    {formatMoney(e.credits)}
                    {e.debits > 0 ? `  -${formatMoney(e.debits)}` : ''}
                  </Text>
                </View>
              ))}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>By staff member</Text>
              {(totals.byUser ?? []).length === 0 ? <Text style={styles.muted}>No entries.</Text> : null}
              {(totals.byUser ?? []).map((u) => (
                <View key={u.userId ?? 'unknown'} style={styles.line}>
                  <Text style={styles.lineName}>
                    {u.name || 'Unknown'} <Text style={styles.muted}>({u.count})</Text>
                  </Text>
                  <Text style={styles.lineValue}>{formatMoney(u.sales)} sales</Text>
                </View>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
    </AdminScreen>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.mini}>
      <Text style={styles.miniLabel}>{label}</Text>
      <Text style={styles.miniValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  toggle: { flexDirection: 'row', backgroundColor: colors.primaryPale, borderRadius: 24, padding: 4 },
  toggleBtn: { flex: 1, minHeight: 44, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  toggleOn: { backgroundColor: colors.primaryButton },
  toggleText: { color: colors.primaryDark, fontWeight: '600' },
  toggleTextOn: { color: colors.white },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  navTitle: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  hero: { backgroundColor: colors.cardDark, borderRadius: 20, padding: 16, gap: 8 },
  heroLabel: { fontSize: 12, color: colors.textOnDarkMuted },
  heroValue: { fontSize: 32, fontWeight: '800', color: colors.textOnDark },
  heroRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  mini: { flex: 1, backgroundColor: colors.cardDarkSoft, borderRadius: 12, padding: 8 },
  miniLabel: { fontSize: 10, color: colors.textOnDarkMuted },
  miniValue: { fontSize: 13, fontWeight: '700', color: colors.textOnDark, marginTop: 2 },
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 14, gap: 8 },
  cardTitle: { fontSize: 14, fontWeight: '700', color: colors.textPrimary },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 130 },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: 130, gap: 4 },
  bar: { width: '70%', maxWidth: 18, minWidth: 4, borderRadius: 4, backgroundColor: colors.primary },
  barLabel: { fontSize: 8, color: colors.textSecondary },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, minHeight: 32, alignItems: 'center' },
  lineName: { flex: 1, fontSize: 14, color: colors.textPrimary },
  lineValue: { fontSize: 14, fontWeight: '700', color: colors.textPrimary },
  muted: { fontSize: 13, color: colors.textSecondary },
});
