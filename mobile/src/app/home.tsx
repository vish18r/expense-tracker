import { memo, useCallback, useMemo, useState } from 'react';
import { Alert, FlatList, Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import {
  countPendingNotificationCandidates,
  deleteTransaction,
  listTransactions,
  monthSummary,
  type MonthSummary,
  type Transaction,
} from '../db';
import { currentMonth, formatMoney, monthLabel, shiftMonth } from '../format';
import { syncNow } from '../sync';

const EMPTY_SUMMARY: MonthSummary = { income: 0, expense: 0, byCategory: [] };
const HISTORY_MONTHS_COUNT = 18;

export default function HomeScreen() {
  const [month, setMonth] = useState(currentMonth());
  const [items, setItems] = useState<Transaction[]>([]);
  const [summary, setSummary] = useState<MonthSummary>(EMPTY_SUMMARY);
  const [pendingNotifications, setPendingNotifications] = useState(0);
  const [monthPickerVisible, setMonthPickerVisible] = useState(false);

  const thisMonth = currentMonth();
  const isCurrentMonth = month === thisMonth;

  const historyMonths = useMemo(
    () => Array.from({ length: HISTORY_MONTHS_COUNT }, (_, i) => shiftMonth(thisMonth, -(i + 1))),
    [thisMonth],
  );

  const load = useCallback(async () => {
    try {
      await syncNow();
    } catch {
      // Sync failures shouldn't block showing the locally-stored data.
    }
    const [tx, sum, pending] = await Promise.all([
      listTransactions(month, ''),
      monthSummary(month),
      countPendingNotificationCandidates(),
    ]);
    setItems(tx);
    setSummary(sum);
    setPendingNotifications(pending);
  }, [month]);

  // Reload whenever this screen comes into focus (e.g. after saving an entry)
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const confirmDelete = useCallback((t: Transaction) => {
    Alert.alert('Delete entry?', `${formatMoney(t.amount)} · ${t.category}`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteTransaction(t.id);
          load();
        },
      },
    ]);
  }, [load]);

  const net = summary.income - summary.expense;

  return (
    <>
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={items}
      keyExtractor={(t) => String(t.id)}
      ListHeaderComponent={
        <View>
          <Pressable
            onPress={() => setMonthPickerVisible(true)}
            style={({ pressed }) => [styles.monthSelector, pressed && styles.pressed]}
          >
            <Text style={styles.monthSelectorText}>
              {isCurrentMonth ? `This month (${monthLabel(month)})` : monthLabel(month)}
            </Text>
            <Text style={styles.monthSelectorChevron}>▾</Text>
          </Pressable>

          <View style={styles.cards}>
            <SummaryCard label="Income" value={formatMoney(summary.income)} color="#1a7f37" />
            <SummaryCard label="Spent" value={formatMoney(summary.expense)} color="#cf222e" />
            <SummaryCard
              label="Net"
              value={formatMoney(net)}
              color={net >= 0 ? '#1a7f37' : '#cf222e'}
            />
          </View>

          {summary.byCategory.length > 0 && (
            <View style={styles.panel}>
              <Text style={styles.panelTitle}>Top spending</Text>
              {summary.byCategory.map((c) => {
                const pct = summary.expense > 0 ? (c.total / summary.expense) * 100 : 0;
                return (
                  <View key={c.category} style={styles.barRow}>
                    <Text style={styles.barLabel}>{c.category}</Text>
                    <View style={styles.barTrack}>
                      <View style={[styles.barFill, { width: `${pct}%` }]} />
                    </View>
                    <Text style={styles.barValue}>{formatMoney(c.total)}</Text>
                  </View>
                );
              })}
            </View>
          )}

          {pendingNotifications > 0 && (
            <Pressable
              onPress={() => router.push('/import-notifications')}
              style={({ pressed }) => [styles.notifBanner, pressed && styles.pressed]}
            >
              <Text style={styles.notifBannerText}>
                {pendingNotifications} payment{pendingNotifications > 1 ? 's' : ''} captured from notifications — tap to review
              </Text>
            </Pressable>
          )}

          <View style={styles.toolbar}>
            <Pressable onPress={() => router.push('/dashboard')} style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}>
              <Text style={styles.secondaryText}>Dashboard</Text>
            </Pressable>
            <Pressable onPress={() => router.push('/import-sms')} style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}>
              <Text style={styles.secondaryText}>Import SMS</Text>
            </Pressable>
            <Pressable onPress={() => router.push('/categories')} style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}>
              <Text style={styles.secondaryText}>Categories</Text>
            </Pressable>
            <Pressable onPress={() => router.push('/settings')} style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}>
              <Text style={styles.secondaryText}>Settings</Text>
            </Pressable>
          </View>
          <Pressable onPress={() => router.push('/add')} style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}>
            <Text style={styles.primaryText}>+ Add income or expense</Text>
          </Pressable>
        </View>
      }
      ListEmptyComponent={
        <Text style={styles.empty}>No entries this month. Tap + to add one.</Text>
      }
      renderItem={({ item }) => <TransactionRow transaction={item} onDelete={confirmDelete} />}
      keyboardShouldPersistTaps="handled"
    />

    <Modal
      visible={monthPickerVisible}
      transparent
      animationType="fade"
      onRequestClose={() => setMonthPickerVisible(false)}
    >
      <Pressable style={styles.modalBackdrop} onPress={() => setMonthPickerVisible(false)}>
        <Pressable style={styles.monthPickerCard} onPress={() => {}}>
          <FlatList
            data={historyMonths}
            keyExtractor={(m) => m}
            ListHeaderComponent={
              <View>
                <Pressable
                  onPress={() => {
                    setMonth(thisMonth);
                    setMonthPickerVisible(false);
                  }}
                  style={[styles.monthOption, isCurrentMonth && styles.monthOptionActive]}
                >
                  <Text style={[styles.monthOptionText, isCurrentMonth && styles.monthOptionTextActive]}>
                    This month ({monthLabel(thisMonth)})
                  </Text>
                </Pressable>
                <Text style={styles.monthHistoryLabel}>History</Text>
              </View>
            }
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  setMonth(item);
                  setMonthPickerVisible(false);
                }}
                style={[styles.monthOption, month === item && styles.monthOptionActive]}
              >
                <Text style={[styles.monthOptionText, month === item && styles.monthOptionTextActive]}>
                  {monthLabel(item)}
                </Text>
              </Pressable>
            )}
          />
        </Pressable>
      </Pressable>
    </Modal>
    </>
  );
}

const TransactionRow = memo(function TransactionRow({
  transaction,
  onDelete,
}: {
  transaction: Transaction;
  onDelete: (t: Transaction) => void;
}) {
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/add', params: { id: String(transaction.id) } })}
      onLongPress={() => onDelete(transaction)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {transaction.receiptUri ? (
        transaction.receiptUri.toLowerCase().endsWith('.pdf') ? (
          <View style={[styles.rowThumb, styles.rowThumbPdf]}>
            <Text style={styles.rowThumbPdfText}>PDF</Text>
          </View>
        ) : (
          <Image source={{ uri: transaction.receiptUri }} style={styles.rowThumb} />
        )
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>
          {transaction.category}
          {transaction.note ? ` · ${transaction.note}` : ''}
        </Text>
        <Text style={styles.rowMeta}>
          {transaction.date} · {transaction.payment}
        </Text>
      </View>
      <Text
        style={[styles.rowAmount, { color: transaction.type === 'income' ? '#1a7f37' : '#cf222e' }]}
      >
        {transaction.type === 'income' ? '+' : '-'}
        {formatMoney(transaction.amount)}
      </Text>
    </Pressable>
  );
});

function SummaryCard({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>{label}</Text>
      <Text style={[styles.cardValue, { color }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f6f8fa' },
  content: { padding: 16 },
  monthSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#d0d7de',
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
  },
  monthSelectorText: { fontSize: 15, fontWeight: '600', color: '#111' },
  monthSelectorChevron: { fontSize: 14, color: '#57606a' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  monthPickerCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    width: '100%',
    maxHeight: '70%',
    paddingVertical: 8,
  },
  monthOption: { paddingHorizontal: 20, paddingVertical: 12 },
  monthOptionActive: { backgroundColor: '#eaeef2' },
  monthOptionText: { fontSize: 15, color: '#1f6feb', fontWeight: '600' },
  monthOptionTextActive: { color: '#111' },
  monthHistoryLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#57606a',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 4,
  },
  cards: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  card: { flex: 1, backgroundColor: '#fff', borderRadius: 12, padding: 12 },
  cardLabel: { fontSize: 12, color: '#57606a' },
  cardValue: { fontSize: 16, fontWeight: '700', marginTop: 4 },
  panel: { backgroundColor: '#fff', borderRadius: 12, padding: 12, marginBottom: 12 },
  panelTitle: { fontWeight: '600', marginBottom: 8, color: '#111' },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 4 },
  barLabel: { width: 90, fontSize: 13, color: '#333' },
  barTrack: { flex: 1, height: 8, backgroundColor: '#eaeef2', borderRadius: 4, overflow: 'hidden' },
  barFill: { height: 8, backgroundColor: '#1f6feb' },
  barValue: { fontSize: 12, color: '#57606a', minWidth: 70, textAlign: 'right' },
  toolbar: { flexDirection: 'row', gap: 8, marginBottom: 8, flexWrap: 'wrap' },
  secondaryBtn: {
    backgroundColor: '#fff',
    borderRadius: 10,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#d0d7de',
  },
  secondaryText: { color: '#1f6feb', fontWeight: '600' },
  primaryBtn: {
    backgroundColor: '#1f6feb',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 12,
  },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  pressed: { opacity: 0.7 },
  notifBanner: {
    backgroundColor: '#eef4ff',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#1f6feb',
  },
  notifBannerText: { color: '#1f6feb', fontWeight: '600', fontSize: 13 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
  },
  rowThumb: { width: 40, height: 40, borderRadius: 6, marginRight: 10, backgroundColor: '#eaeef2' },
  rowThumbPdf: { alignItems: 'center', justifyContent: 'center' },
  rowThumbPdfText: { fontSize: 9, fontWeight: '700', color: '#57606a' },
  rowTitle: { fontSize: 15, fontWeight: '600', color: '#111' },
  rowMeta: { fontSize: 12, color: '#57606a', marginTop: 2 },
  rowAmount: { fontSize: 15, fontWeight: '700', marginLeft: 8 },
  empty: { textAlign: 'center', color: '#57606a', marginTop: 24 },
});
