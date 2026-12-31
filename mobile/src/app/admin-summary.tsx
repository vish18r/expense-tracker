import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { space } from '../ui/designTokens';
import { withScreen } from '../ui/Screen';
import {Highlight} from '../components/SearchBar';
import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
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
import { useStyles, useTheme } from '../themeMode';
import { fonts, type Palette } from '../theme';
import Chip from '../ui/Chip';
import { Card, SectionTitle } from '../ui/kit';

type Mode = 'day' | 'month';
type Bar = { label: string; value: number };

function AdminSummaryScreen() {
  const query = '';
  const colors = useTheme();
  const styles = useStyles(makeStyles);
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
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.chipRow}>
          {(['day', 'month'] as Mode[]).map((m) => (
            <Chip key={m} label={m === 'day' ? 'Daily' : 'Monthly'} selected={mode === m} onPress={() => setMode(m)} />
          ))}
        </View>

        <View style={styles.nav}>
          <PressableScale accessibilityRole="button" accessibilityLabel="Previous" onPress={goPrev} style={styles.navBtn}>
            <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
          </PressableScale>
          <Text style={styles.navTitle}>{title}</Text>
          <PressableScale accessibilityRole="button" accessibilityLabel="Next" onPress={goNext} style={[styles.navBtn, !canGoNext && { opacity: 0.35 }]}>
            <Ionicons name="chevron-forward" size={24} color={colors.textPrimary} />
          </PressableScale>
        </View>

        {error ? <ErrorNote message={error.text} expired={error.expired} onRetry={load} /> : null}
        {loading && !totals ? <ActivityIndicator color={colors.primary} style={{ marginTop: space.md }} /> : null}

        {totals ? (
          <>
            <Card style={styles.hero}>
              <Text style={styles.heroLabel}>{mode === 'day' ? 'Sales today' : 'Sales this month'} (UPI and cash)</Text>
              <Text style={styles.heroValue}>{formatMoney(totals.sales)}</Text>
              <View style={styles.heroRow}>
                <Mini label="Credits" value={formatMoney(totals.credits)} />
                <Mini label="Debits" value={formatMoney(totals.debits)} />
                <Mini label="Net" value={netText(totals.net)} />
                <Mini label="Payments" value={String(totals.paymentCount)} />
              </View>
            </Card>

            {bars.length > 0 ? (
              <Card>
                <SectionTitle style={styles.cardTitle}>{mode === 'day' ? 'Credits by type' : 'Sales by day'}</SectionTitle>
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
              </Card>
            ) : null}

            <Card>
              <SectionTitle style={styles.cardTitle}>By event type</SectionTitle>
              {(totals.byEventType ?? []).length === 0 ? <Text style={styles.muted}>No entries.</Text> : null}
              {(totals.byEventType ?? []).map((e) => (
                <View key={e.eventType} style={styles.line}>
                  <Text style={styles.lineName}>
                    <Highlight text={eventLabel(e.eventType)} query={query}/> <Text style={styles.muted}>({e.count})</Text>
                  </Text>
                  <Text style={styles.lineValue}>
                    {formatMoney(e.credits)}
                    {e.debits > 0 ? `  -${formatMoney(e.debits)}` : ''}
                  </Text>
                </View>
              ))}
            </Card>

            <Card>
              <SectionTitle style={styles.cardTitle}>By staff member</SectionTitle>
              {(totals.byUser ?? []).length === 0 ? <Text style={styles.muted}>No entries.</Text> : null}
              {(totals.byUser ?? []).map((u) => (
                <View key={u.userId ?? 'unknown'} style={styles.line}>
                  <Text style={styles.lineName}>
                    <Highlight query={query} text={u.name || 'Unknown'}/> <Text style={styles.muted}>({u.count})</Text>
                  </Text>
                  <Text style={styles.lineValue}>{formatMoney(u.sales)} sales</Text>
                </View>
              ))}
            </Card>
          </>
        ) : null}
      </ScrollView>
    </AdminScreen>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.mini}>
      <Text style={styles.miniLabel}>{label}</Text>
      <Text style={styles.miniValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: space.xs, gap: space.sm, paddingBottom: space.md },
  chipRow: { flexDirection: 'row', gap: space.xs },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: 'center', justifyContent: 'center' },
  navTitle: { fontWeight: fonts.semiBold, fontSize: typeScale.heading, color: colors.textPrimary },
  hero: { gap: space.xs },
  heroLabel: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary },
  heroValue: { fontWeight: fonts.bold, fontSize: typeScale.display, color: colors.textPrimary, fontVariant: ['tabular-nums'] },
  heroRow: { flexDirection: 'row', gap: space.xs, marginTop: space.xs },
  mini: { flex: 1, backgroundColor: colors.surface, borderRadius: 16, padding: space.xs },
  miniLabel: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary },
  miniValue: { fontWeight: fonts.semiBold, fontSize: typeScale.body, color: colors.textPrimary, marginTop: 2 },
  cardTitle: { marginTop: 0, marginBottom: 12 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 130 },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: 130, gap: space.xxs },
  bar: { width: '70%', maxWidth: 18, minWidth: 4, borderRadius: 4, backgroundColor: colors.primary },
  barLabel: { fontWeight: fonts.regular, fontSize: typeScale.small, color: colors.textSecondary },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: space.xs, minHeight: 40, alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.border },
  lineName: { flex: 1, fontWeight: fonts.regular, fontSize: typeScale.body, color: colors.textPrimary },
  lineValue: { fontWeight: fonts.semiBold, fontSize: typeScale.body, color: colors.textPrimary, fontVariant: ['tabular-nums'] },
  muted: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary },
});

export default withScreen(AdminSummaryScreen, { bottom:true });
