import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import AdminScreen, { ErrorNote } from '../components/admin/AdminScreen';
import { handleForbidden } from '../components/admin/adminFailure';
import PressableScale from '../ui/PressableScale';
import { haptic } from '../ui/motion';
import { fetchAdminUsers } from '../api/admin';
import { fetchLedger, reverseLedgerEntry } from '../api/ledger';
import { failureText } from '../api/authedRequest';
import { canReverse, entryTotals, eventLabel, formatDateTimeIST, isDateKey, LEDGER_EVENT_TYPES, netText, signedAmountText } from '../adminQuery';
import { istDateKey, shiftDay } from '../collectionStats';
import { formatMoney } from '../format';
import type { AdminUser, LedgerEntry } from '../adminTypes';
import { colors } from '../theme/colors';

type Applied = { from: string; to: string; user: string | null; eventType: string | null };

const Row = memo(function Row({ item, onReverse }: { item: LedgerEntry; onReverse: (e: LedgerEntry) => void }) {
  const isReversal = item.eventType === 'REVERSAL';
  return (
    <View style={styles.row}>
      <View style={styles.rowTop}>
        <Text style={[styles.payer, item.reversed && styles.struck]} numberOfLines={1}>
          {item.payerName || eventLabel(item.eventType)}
        </Text>
        <Text style={[styles.amount, { color: item.direction === 'CREDIT' ? colors.income : colors.expense }, item.reversed && styles.struck]}>
          {signedAmountText(item.amount, item.direction)}
        </Text>
      </View>
      <View style={styles.rowMid}>
        <View style={[styles.badge, isReversal && styles.badgeWarn]}>
          <Text style={[styles.badgeText, isReversal && { color: colors.expense }]}>{eventLabel(item.eventType)}</Text>
        </View>
        {item.reversed ? (
          <View style={[styles.badge, styles.badgeWarn]}>
            <Text style={[styles.badgeText, { color: colors.expense }]}>Reversed</Text>
          </View>
        ) : null}
        <Text style={styles.meta}>#{item.entryNumber}</Text>
      </View>
      <Text style={styles.meta}>
        {formatDateTimeIST(item.occurredAt)}
        {item.enteredByName ? `  by ${item.enteredByName}` : ''}
      </Text>
      {item.reversalReason ? <Text style={styles.meta}>Reason: {item.reversalReason}</Text> : null}
      {canReverse(item) ? (
        <PressableScale accessibilityRole="button" accessibilityLabel={`Reverse entry ${item.entryNumber}`} onPress={() => onReverse(item)} style={styles.reverseBtn}>
          <Text style={styles.reverseText}>Reverse</Text>
        </PressableScale>
      ) : null}
    </View>
  );
});

export default function AdminLedgerScreen() {
  const today = istDateKey(Date.now());
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [user, setUser] = useState<string | null>(null);
  const [eventType, setEventType] = useState<string | null>(null);
  const [applied, setApplied] = useState<Applied>({ from: today, to: today, user: null, eventType: null });
  const [staff, setStaff] = useState<AdminUser[]>([]);
  const [items, setItems] = useState<LedgerEntry[]>([]);
  const [page, setPage] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ text: string; expired: boolean } | null>(null);
  const [target, setTarget] = useState<LedgerEntry | null>(null);

  const datesOk = isDateKey(from) && isDateKey(to) && from <= to;

  const load = useCallback(
    async (reset: boolean, nextPage = 0) => {
      setLoading(true);
      const res = await fetchLedger({ ...applied, page: nextPage, size: 30 });
      setLoading(false);
      if (res.kind === 'ok') {
        setError(null);
        setItems((prev) => (reset ? res.data.items : [...prev, ...res.data.items]));
        setPage(res.data.page);
        setHasNext(res.data.hasNext);
        return;
      }
      if (handleForbidden(res)) return;
      setError({ text: failureText(res), expired: res.kind === 'expired' });
    },
    [applied],
  );

  useFocusEffect(
    useCallback(() => {
      load(true);
    }, [load]),
  );

  // Staff list for the user filter (best effort: the filter just stays on "All" if it fails).
  useEffect(() => {
    fetchAdminUsers(0, 100).then((res) => {
      if (res.kind === 'ok') setStaff(res.data.items.filter((u) => u.role !== 'USER'));
    });
  }, []);

  const apply = (next: Partial<Applied> & { from?: string; to?: string }) => {
    const merged: Applied = { from, to, user, eventType, ...next };
    if (!isDateKey(merged.from) || !isDateKey(merged.to) || merged.from > merged.to) return;
    setApplied(merged);
  };

  const totals = useMemo(() => entryTotals(items), [items]);
  const onReverse = useCallback((e: LedgerEntry) => setTarget(e), []);

  return (
    <AdminScreen title="Ledger">
      {error ? <ErrorNote message={error.text} expired={error.expired} onRetry={() => load(true)} /> : null}
      <FlatList
        data={items}
        keyExtractor={(e) => e.id}
        renderItem={({ item }) => <Row item={item} onReverse={onReverse} />}
        contentContainerStyle={styles.list}
        refreshing={loading && items.length === 0}
        onRefresh={() => load(true)}
        ListHeaderComponent={
          <View style={{ gap: 10 }}>
            <View style={styles.card}>
              <View style={styles.dateRow}>
                <View style={styles.dateCol}>
                  <Text style={styles.label}>From</Text>
                  <TextInput value={from} onChangeText={setFrom} placeholder="YYYY-MM-DD" maxLength={10} style={[styles.dateInput, !isDateKey(from) && styles.dateBad]} accessibilityLabel="From date" />
                </View>
                <View style={styles.dateCol}>
                  <Text style={styles.label}>To</Text>
                  <TextInput value={to} onChangeText={setTo} placeholder="YYYY-MM-DD" maxLength={10} style={[styles.dateInput, !isDateKey(to) && styles.dateBad]} accessibilityLabel="To date" />
                </View>
                <PressableScale accessibilityRole="button" onPress={() => apply({})} style={[styles.applyBtn, !datesOk && styles.applyOff]}>
                  <Text style={styles.applyText}>Apply</Text>
                </PressableScale>
              </View>
              <View style={styles.chipRow}>
                <Chip label="Today" active={applied.from === today && applied.to === today} onPress={() => { setFrom(today); setTo(today); apply({ from: today, to: today }); }} />
                <Chip label="Last 7 days" onPress={() => { const f = shiftDay(today, -6); setFrom(f); setTo(today); apply({ from: f, to: today }); }} />
                <Chip label="This month" onPress={() => { const f = `${today.slice(0, 7)}-01`; setFrom(f); setTo(today); apply({ from: f, to: today }); }} />
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                <Chip label="All types" active={eventType === null} onPress={() => { setEventType(null); apply({ eventType: null }); }} />
                {LEDGER_EVENT_TYPES.map((t) => (
                  <Chip key={t} label={eventLabel(t)} active={eventType === t} onPress={() => { setEventType(t); apply({ eventType: t }); }} />
                ))}
              </ScrollView>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                <Chip label="All staff" active={user === null} onPress={() => { setUser(null); apply({ user: null }); }} />
                {staff.map((u) => (
                  <Chip key={u.id} label={u.name || u.email} active={user === u.id} onPress={() => { setUser(u.id); apply({ user: u.id }); }} />
                ))}
              </ScrollView>
            </View>

            <View style={styles.totals}>
              <Stat label="Credits" value={formatMoney(totals.credits)} color={colors.income} />
              <Stat label="Debits" value={formatMoney(totals.debits)} color={colors.expense} />
              <Stat label="Net" value={netText(totals.net)} />
              <Stat label="Entries" value={String(totals.count)} />
            </View>
            <Text style={styles.note}>
              Totals cover the {items.length} loaded {items.length === 1 ? 'entry' : 'entries'}
              {hasNext ? ' (load more to include the rest).' : '.'}
            </Text>
          </View>
        }
        ListEmptyComponent={loading ? <ActivityIndicator color={colors.primary} /> : <Text style={styles.empty}>No entries for these filters.</Text>}
        ListFooterComponent={
          hasNext ? (
            <PressableScale accessibilityRole="button" onPress={() => load(false, page + 1)} style={styles.more}>
              <Text style={styles.moreText}>{loading ? 'Loading...' : 'Load more'}</Text>
            </PressableScale>
          ) : undefined
        }
      />
      {target ? (
        <ReverseDialog
          entry={target}
          onClose={() => setTarget(null)}
          onDone={() => {
            setTarget(null);
            load(true);
          }}
        />
      ) : null}
    </AdminScreen>
  );
}

function ReverseDialog({ entry, onClose, onDone }: { entry: LedgerEntry; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ok = reason.trim().length > 0;

  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await reverseLedgerEntry(entry.id, reason.trim());
    setBusy(false);
    if (res.kind === 'ok') {
      haptic.success();
      Alert.alert('Entry reversed', 'A reversal entry was added. The original stays in the books.');
      onDone();
      return;
    }
    if (handleForbidden(res)) return;
    setError(failureText(res, 'Could not reverse this entry.'));
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>Reverse entry #{entry.entryNumber}?</Text>
          <Text style={styles.sheetText}>
            {signedAmountText(entry.amount, entry.direction)} {entry.payerName ? `from ${entry.payerName}` : eventLabel(entry.eventType)}. Entries are never edited or deleted: this adds an opposite entry that cancels it.
          </Text>
          <Text style={styles.label}>Reason (required)</Text>
          <TextInput value={reason} onChangeText={setReason} placeholder="Why is this being reversed?" maxLength={500} multiline style={styles.reasonInput} accessibilityLabel="Reason" />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.sheetActions}>
            <PressableScale accessibilityRole="button" onPress={onClose} style={styles.cancelBtn}>
              <Text style={styles.cancelText}>Cancel</Text>
            </PressableScale>
            <PressableScale accessibilityRole="button" accessibilityState={{ disabled: !ok || busy }} onPress={ok && !busy ? submit : undefined} style={[styles.confirmBtn, (!ok || busy) && styles.applyOff]}>
              {busy ? <ActivityIndicator color={colors.white} /> : <Text style={styles.confirmText}>Reverse</Text>}
            </PressableScale>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  return (
    <PressableScale accessibilityRole="button" accessibilityState={{ selected: !!active }} onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </PressableScale>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, color ? { color } : null]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 10, paddingBottom: 40 },
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 12, gap: 10 },
  dateRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  dateCol: { flex: 1, gap: 4 },
  label: { fontSize: 12, color: colors.textSecondary },
  dateInput: { minHeight: 44, borderRadius: 10, backgroundColor: colors.inputBackground, paddingHorizontal: 10, color: colors.textPrimary },
  dateBad: { borderWidth: 1, borderColor: colors.expense },
  applyBtn: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: colors.primaryButton, alignItems: 'center', justifyContent: 'center' },
  applyOff: { opacity: 0.45 },
  applyText: { color: colors.white, fontWeight: '700' },
  chipRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  chip: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  chipActive: { backgroundColor: colors.primaryPale, borderColor: colors.primary },
  chipText: { fontSize: 13, color: colors.textSecondary },
  chipTextActive: { color: colors.primaryDark, fontWeight: '700' },
  totals: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, backgroundColor: colors.cardDark, borderRadius: 14, padding: 10 },
  statLabel: { fontSize: 11, color: colors.textOnDarkMuted },
  statValue: { fontSize: 15, fontWeight: '700', color: colors.textOnDark, marginTop: 2 },
  note: { fontSize: 11, color: colors.textSecondary },
  row: { backgroundColor: colors.card, borderRadius: 14, padding: 12, gap: 6 },
  rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  rowMid: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  payer: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.textPrimary },
  amount: { fontSize: 15, fontWeight: '700' },
  struck: { textDecorationLine: 'line-through', opacity: 0.6 },
  badge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 12, backgroundColor: colors.primaryPale },
  badgeWarn: { backgroundColor: colors.expensePale },
  badgeText: { fontSize: 11, fontWeight: '700', color: colors.primaryDark },
  meta: { fontSize: 12, color: colors.textSecondary },
  reverseBtn: { alignSelf: 'flex-start', minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: colors.expensePale, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  reverseText: { color: colors.expense, fontWeight: '700' },
  empty: { textAlign: 'center', color: colors.textSecondary, marginTop: 24 },
  more: { minHeight: 44, borderRadius: 22, backgroundColor: colors.primaryPale, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  moreText: { color: colors.primaryDark, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: 20 },
  sheet: { backgroundColor: colors.card, borderRadius: 20, padding: 16, gap: 10 },
  sheetTitle: { fontSize: 17, fontWeight: '700', color: colors.textPrimary },
  sheetText: { fontSize: 13, color: colors.textSecondary },
  reasonInput: { minHeight: 80, borderRadius: 12, backgroundColor: colors.inputBackground, padding: 12, color: colors.textPrimary, textAlignVertical: 'top' },
  sheetActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  cancelBtn: { minHeight: 44, paddingHorizontal: 18, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  cancelText: { color: colors.textSecondary, fontWeight: '600' },
  confirmBtn: { minHeight: 44, paddingHorizontal: 22, borderRadius: 22, backgroundColor: colors.expense, alignItems: 'center', justifyContent: 'center' },
  confirmText: { color: colors.white, fontWeight: '700' },
  error: { fontSize: 13, color: colors.expense },
});
