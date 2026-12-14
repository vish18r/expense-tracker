import { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  Alert,
  AppState,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Crypto from 'expo-crypto';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { insertCollectionEntry, listCollectionBetween } from '../db';
import { prepareManualEntry, singleFlight } from '../collectionEntry';
import { ledgerSyncNow, refreshLedgerCounts } from '../ledgerSync';
import { getLedgerSnapshot, subscribeLedgerStatus } from '../ledgerStatus';
import { formatMoney } from '../format';
import {
  bestDay,
  dayCsv,
  dayLabel,
  dayRange,
  formatTimeIST,
  hourlyTotals,
  istDateKey,
  istMonthKey,
  monthRange,
  salesTotal,
  shiftDay,
  summarizeDay,
  type CollectionRow,
} from '../collectionStats';
import { notifyCollectionChanged, subscribeCollectionChanged } from '../collectionEvents';
import { colors } from '../theme/colors';
import HeaderGradient from '../ui/HeaderGradient';
import HamburgerButton from '../components/HamburgerButton';
import PressableScale from '../ui/PressableScale';
import { haptic } from '../ui/motion';

const BADGES: Record<string, { label: string; fg: string; bg: string }> = {
  UPI_SALE: { label: 'UPI sale', fg: colors.primaryDark, bg: colors.primaryPale },
  CASH_SALE: { label: 'Cash sale', fg: colors.income, bg: colors.incomePale },
  SETTLEMENT: { label: 'Settlement', fg: colors.textSecondary, bg: colors.inputBackground },
  REFUND: { label: 'Refund', fg: colors.expense, bg: colors.expensePale },
  OTHER: { label: 'Other', fg: colors.textSecondary, bg: colors.inputBackground },
};

const Row = memo(function Row({ item, fresh }: { item: CollectionRow; fresh: boolean }) {
  const reduce = useReducedMotion();
  const flash = useSharedValue(fresh && !reduce ? 1 : 0);
  useEffect(() => {
    if (fresh && !reduce) {
      flash.value = 1;
      flash.value = withTiming(0, { duration: 2200 });
    }
  }, [fresh, reduce, flash]);
  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.value }));
  const badge = BADGES[item.eventType] ?? BADGES.OTHER;
  return (
    <View style={styles.row} accessible accessibilityLabel={`${formatTimeIST(item.occurredAt)}, ${item.payerName}, ${formatMoney(item.amount)}, ${badge.label}`}>
      <Animated.View pointerEvents="none" style={[styles.flash, flashStyle]} />
      <Text style={styles.rowTime}>{formatTimeIST(item.occurredAt)}</Text>
      {item.synced === 0 ? <View style={styles.waitDot} accessibilityLabel="Waiting to sync" /> : null}
      <View style={{ flex: 1 }}>
        <Text style={styles.rowName} numberOfLines={1}>{item.payerName}</Text>
        <View style={[styles.badge, { backgroundColor: badge.bg }]}>
          <Text style={[styles.badgeText, { color: badge.fg }]}>{badge.label}</Text>
        </View>
      </View>
      <Text style={styles.rowAmount}>{formatMoney(item.amount)}</Text>
    </View>
  );
});

function LedgerLabel() {
  const l = useSyncExternalStore(subscribeLedgerStatus, getLedgerSnapshot, getLedgerSnapshot);
  if (l.state === 'idle' && l.pending === 0) return null;
  let text: string;
  if (l.state === 'local-only') text = 'Saved on this phone only';
  else if (l.state === 'syncing') text = 'Syncing...';
  else if (l.pending > 0) text = `${l.pending} ${l.pending === 1 ? 'entry' : 'entries'} waiting to sync`;
  else text = l.rejected > 0 ? `Synced (${l.rejected} rejected by the server)` : 'Synced';
  const canRetry = l.state !== 'syncing' && l.state !== 'local-only';
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${text}. Tap to retry`}
      disabled={!canRetry}
      onPress={() => void ledgerSyncNow()}
      style={styles.ledgerLabel}
    >
      <View style={[styles.ledgerDot, l.pending > 0 ? styles.ledgerDotWait : styles.ledgerDotOk]} />
      <Text style={styles.ledgerText}>{text}</Text>
    </PressableScale>
  );
}

export default function DailyCollectionScreen() {
  const insets = useSafeAreaInsets();
  const todayKey = istDateKey(Date.now());
  const [dayKey, setDayKey] = useState(todayKey);
  const [rows, setRows] = useState<CollectionRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [fresh, setFresh] = useState<Set<number>>(new Set());
  const [addOpen, setAddOpen] = useState(false);
  const [cashAmount, setCashAmount] = useState('');
  const [cashNote, setCashNote] = useState('');
  const [saving, setSaving] = useState(false);
  // The idempotency key is made once when the form opens, before anything is saved, so a double tap or a retry can never create two entries.
  const draft = useRef<{ fingerprint: string; idempotencyKey: string } | null>(null);
  const seen = useRef<Set<number> | null>(null);
  const dayKeyRef = useRef(dayKey);
  dayKeyRef.current = dayKey;

  const load = useCallback(async () => {
    const key = dayKeyRef.current;
    const month = monthRange(istMonthKey(dayRange(key).start));
    const yesterday = dayRange(shiftDay(key, -1));
    const from = Math.min(month.start, yesterday.start);
    const all = (await listCollectionBetween(from, month.end)) as CollectionRow[];
    // Month/yesterday/day figures are derived from this one query.
    if (seen.current === null) {
      seen.current = new Set(all.map((r) => r.id));
    } else {
      const newIds = all.filter((r) => !seen.current!.has(r.id)).map((r) => r.id);
      if (newIds.length) {
        newIds.forEach((id) => seen.current!.add(id));
        setFresh(new Set(newIds));
        setTimeout(() => setFresh(new Set()), 2600);
      }
    }
    setRows(all);
    setLoaded(true);
    void refreshLedgerCounts();
  }, []);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => {});
      const unsub = subscribeCollectionChanged(() => load().catch(() => {}));
      const timer = setInterval(() => load().catch(() => {}), 3000);
      const appSub = AppState.addEventListener('change', (s) => {
        if (s === 'active') load().catch(() => {});
      });
      return () => {
        unsub();
        clearInterval(timer);
        appSub.remove();
      };
    }, [load]),
  );

  // Switching day re-queries immediately (the month and yesterday ranges depend on it).
  useEffect(() => {
    load().catch(() => {});
  }, [dayKey, load]);

  const stats = useMemo(() => {
    const day = dayRange(dayKey);
    const dayRows = rows.filter((r) => r.occurredAt >= day.start && r.occurredAt < day.end);
    const yRange = dayRange(shiftDay(dayKey, -1));
    const yRows = rows.filter((r) => r.occurredAt >= yRange.start && r.occurredAt < yRange.end);
    const mRange = monthRange(istMonthKey(day.start));
    const monthRows = rows.filter((r) => r.occurredAt >= mRange.start && r.occurredAt < mRange.end);
    const today = summarizeDay(dayRows);
    const yesterdayTotal = salesTotal(yRows);
    return {
      dayRows,
      today,
      yesterdayTotal,
      monthTotal: salesTotal(monthRows),
      best: bestDay(monthRows),
      hours: hourlyTotals(dayRows),
    };
  }, [rows, dayKey]);

  const isToday = dayKey === todayKey;
  const diff = stats.today.total - stats.yesterdayTotal;
  const compare =
    stats.yesterdayTotal === 0
      ? stats.today.total > 0
        ? 'No sales on the previous day'
        : 'No sales yet'
      : `${diff >= 0 ? '▲' : '▼'} ${formatMoney(Math.abs(diff))} (${Math.abs(Math.round((diff / stats.yesterdayTotal) * 100))}%) ${diff >= 0 ? 'more' : 'less'} than the previous day`;

  const maxHour = Math.max(1, ...stats.hours);

  const openAdd = () => {
    draft.current = prepareManualEntry(() => Crypto.randomUUID());
    setAddOpen(true);
  };

  const closeAdd = () => {
    draft.current = null;
    setAddOpen(false);
  };

  const saveCash = useMemo(
    () =>
      singleFlight(async () => {
        const amount = Number(cashAmount.replace(/,/g, ''));
        if (!Number.isFinite(amount) || amount <= 0) {
          Alert.alert('Enter an amount', 'Type the cash received, for example 150.');
          return;
        }
        const entry = draft.current ?? prepareManualEntry(() => Crypto.randomUUID());
        setSaving(true);
        try {
          await insertCollectionEntry({
            fingerprint: entry.fingerprint,
            idempotencyKey: entry.idempotencyKey,
            source: 'manual',
            eventType: 'CASH_SALE',
            payerName: cashNote.trim() || 'Cash sale',
            amount,
            occurredAt: Date.now(),
          });
        } finally {
          setSaving(false);
        }
        draft.current = null;
        haptic.success();
        setCashAmount('');
        setCashNote('');
        setAddOpen(false);
        setDayKey(istDateKey(Date.now()));
        notifyCollectionChanged();
        await load();
        void ledgerSyncNow();
      }),
    [cashAmount, cashNote, load],
  );

  const exportCsv = async () => {
    try {
      await Share.share({ title: `Collection ${dayKey}`, message: dayCsv(dayKey, stats.dayRows) });
    } catch {
      Alert.alert('Could not share', 'Try again.');
    }
  };

  return (
    <View style={styles.screen}>
      <HeaderGradient height={220} />
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <HamburgerButton />
        <Text style={styles.title} accessibilityRole="header">Daily collection</Text>
        <PressableScale accessibilityRole="button" accessibilityLabel="Export day to CSV" onPress={exportCsv} style={styles.navBtn}>
          <Ionicons name="share-outline" size={22} color={colors.textPrimary} />
        </PressableScale>
      </View>

      <FlatList
        data={stats.dayRows}
        keyExtractor={(r) => String(r.id)}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 110, gap: 10 }}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            <View style={styles.dateRow}>
              <PressableScale accessibilityRole="button" accessibilityLabel="Previous day" onPress={() => setDayKey(shiftDay(dayKey, -1))} style={styles.navBtn}>
                <Ionicons name="chevron-back" size={20} color={colors.textPrimary} />
              </PressableScale>
              <Text style={styles.dateLabel}>{isToday ? `Today, ${dayLabel(dayKey)}` : dayLabel(dayKey)}</Text>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel="Next day"
                disabled={isToday}
                onPress={() => setDayKey(shiftDay(dayKey, 1))}
                style={[styles.navBtn, isToday && { opacity: 0.35 }]}
              >
                <Ionicons name="chevron-forward" size={20} color={colors.textPrimary} />
              </PressableScale>
              {!isToday ? (
                <PressableScale accessibilityRole="button" onPress={() => setDayKey(todayKey)} style={styles.todayChip}>
                  <Text style={styles.todayChipText}>Today</Text>
                </PressableScale>
              ) : null}
            </View>

            <View style={styles.hero}>
              <Text style={styles.heroLabel}>{isToday ? "Today's collection" : 'Collection'}</Text>
              <Text style={styles.heroAmount} accessibilityLabel={`Collection ${formatMoney(stats.today.total)}`}>{formatMoney(stats.today.total)}</Text>
              <View style={styles.heroRow}>
                <View style={styles.heroStat}>
                  <Text style={styles.heroStatValue}>{stats.today.count}</Text>
                  <Text style={styles.heroStatLabel}>Payments</Text>
                </View>
                <View style={styles.heroStat}>
                  <Text style={styles.heroStatValue}>{formatMoney(Math.round(stats.today.average))}</Text>
                  <Text style={styles.heroStatLabel}>Average</Text>
                </View>
              </View>
              <Text style={styles.compare}>{compare}</Text>
            </View>

            <View style={styles.twoCol}>
              <View style={styles.smallCard}>
                <Text style={styles.smallLabel}>This month</Text>
                <Text style={styles.smallValue}>{formatMoney(stats.monthTotal)}</Text>
              </View>
              <View style={styles.smallCard}>
                <Text style={styles.smallLabel}>Best day</Text>
                <Text style={styles.smallValue}>{stats.best ? formatMoney(stats.best.total) : '-'}</Text>
                {stats.best ? <Text style={styles.smallSub}>{dayLabel(stats.best.key)}</Text> : null}
              </View>
            </View>

            <View style={styles.chartCard}>
              <Text style={styles.sectionTitle}>Busiest hours</Text>
              <View style={styles.bars} accessible accessibilityLabel="Bar chart of collection by hour">
                {stats.hours.map((v, h) => (
                  <View key={h} style={styles.barCol}>
                    <View style={[styles.bar, { height: Math.max(v > 0 ? 4 : 2, (v / maxHour) * 70), opacity: v > 0 ? 1 : 0.25 }]} />
                  </View>
                ))}
              </View>
              <View style={styles.axis}>
                {['12a', '6a', '12p', '6p', '11p'].map((t) => (
                  <Text key={t} style={styles.axisText}>{t}</Text>
                ))}
              </View>
            </View>

            <LedgerLabel />
            <PressableScale accessibilityRole="button" onPress={openAdd} style={styles.addBtn}>
              <Ionicons name="add" size={20} color={colors.white} />
              <Text style={styles.addText}>Add cash sale</Text>
            </PressableScale>

            <Text style={styles.sectionTitle}>Payments</Text>
          </View>
        }
        renderItem={({ item }) => <Row item={item} fresh={fresh.has(item.id)} />}
        ListEmptyComponent={
          loaded ? <Text style={styles.empty}>No payments on this day yet. Paytm for Business payments appear here by themselves.</Text> : undefined
        }
      />

      <Modal visible={addOpen} transparent animationType="fade" onRequestClose={closeAdd}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>Add cash sale</Text>
            <TextInput
              value={cashAmount}
              onChangeText={setCashAmount}
              keyboardType="decimal-pad"
              placeholder="Amount"
              placeholderTextColor={colors.textSecondary}
              style={styles.input}
              accessibilityLabel="Cash amount"
              autoFocus
            />
            <TextInput
              value={cashNote}
              onChangeText={setCashNote}
              placeholder="Name or note (optional)"
              placeholderTextColor={colors.textSecondary}
              style={styles.input}
              accessibilityLabel="Name or note"
            />
            <View style={styles.modalActions}>
              <PressableScale accessibilityRole="button" onPress={closeAdd} style={styles.cancel}>
                <Text style={styles.cancelText}>Cancel</Text>
              </PressableScale>
              <PressableScale accessibilityRole="button" onPress={() => void saveCash()} disabled={saving} style={[styles.save, saving && styles.saveDisabled]}>
                <Text style={styles.saveText}>{saving ? 'Saving...' : 'Save'}</Text>
              </PressableScale>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8 },
  title: { fontSize: 18, fontWeight: '800', color: colors.textPrimary },
  navBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  dateLabel: { flex: 1, textAlign: 'center', fontSize: 15, fontWeight: '700', color: colors.textPrimary },
  todayChip: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  todayChipText: { color: colors.primaryDark, fontWeight: '700' },
  hero: { backgroundColor: colors.cardDark, borderRadius: 22, padding: 18 },
  heroLabel: { color: colors.textOnDarkMuted, fontSize: 13 },
  heroAmount: { color: colors.textOnDark, fontSize: 38, fontWeight: '800', marginTop: 4 },
  heroRow: { flexDirection: 'row', gap: 24, marginTop: 12 },
  heroStat: {},
  heroStatValue: { color: colors.textOnDark, fontSize: 17, fontWeight: '700' },
  heroStatLabel: { color: colors.textOnDarkMuted, fontSize: 12 },
  compare: { color: colors.textOnDarkMuted, fontSize: 12, marginTop: 12 },
  twoCol: { flexDirection: 'row', gap: 12 },
  smallCard: { flex: 1, backgroundColor: colors.card, borderRadius: 18, padding: 14 },
  smallLabel: { color: colors.textSecondary, fontSize: 12 },
  smallValue: { color: colors.textPrimary, fontSize: 18, fontWeight: '800', marginTop: 4 },
  smallSub: { color: colors.textSecondary, fontSize: 11, marginTop: 2 },
  chartCard: { backgroundColor: colors.card, borderRadius: 18, padding: 14 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
  bars: { flexDirection: 'row', alignItems: 'flex-end', height: 74, marginTop: 10, gap: 2 },
  barCol: { flex: 1, justifyContent: 'flex-end' },
  bar: { backgroundColor: colors.primary, borderRadius: 2 },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  axisText: { fontSize: 10, color: colors.textSecondary },
  addBtn: { minHeight: 52, borderRadius: 12, backgroundColor: colors.primaryButton, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  addText: { color: colors.white, fontWeight: '700', fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 14, backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden' },
  flash: { ...StyleSheet.absoluteFill, backgroundColor: colors.primaryPale },
  rowTime: { width: 64, fontSize: 12, color: colors.textSecondary },
  rowName: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  badge: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, marginTop: 3 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  rowAmount: { fontSize: 16, fontWeight: '800', color: colors.income },
  empty: { textAlign: 'center', color: colors.textSecondary, marginTop: 24, paddingHorizontal: 20 },
  backdrop: { flex: 1, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', padding: 24 },
  modal: { width: '100%', backgroundColor: colors.card, borderRadius: 20, padding: 20, gap: 10 },
  modalTitle: { fontSize: 17, fontWeight: '700', color: colors.textPrimary },
  input: { minHeight: 48, borderRadius: 12, backgroundColor: colors.inputBackground, paddingHorizontal: 14, color: colors.textPrimary, fontSize: 15 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 6 },
  cancel: { minHeight: 44, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  cancelText: { color: colors.textSecondary, fontWeight: '600' },
  save: { minHeight: 44, paddingHorizontal: 22, borderRadius: 22, backgroundColor: colors.primaryButton, alignItems: 'center', justifyContent: 'center' },
  saveText: { color: colors.white, fontWeight: '700' },
  saveDisabled: { opacity: 0.6 },
  waitDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.warning, marginRight: 6 },
  ledgerLabel: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start' },
  ledgerDot: { width: 8, height: 8, borderRadius: 4 },
  ledgerDotWait: { backgroundColor: colors.warning },
  ledgerDotOk: { backgroundColor: colors.income },
  ledgerText: { color: colors.textSecondary, fontSize: 13 },
});
