import { memo, useCallback, useMemo, useState } from 'react';
import { Alert, FlatList, Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import {
  countPendingNotificationCandidates,
  deleteTransaction,
  hasEntriesToday,
  listTransactions,
  monthSummary,
  type MonthSummary,
  type Transaction,
} from '../db';
import { currentMonth, formatMoney, monthLabel, shiftMonth } from '../format';
import { syncNow } from '../sync';
import { dismissReminderForToday, isReminderDismissedToday } from '../reminders';
import ReminderBanner from '../components/ReminderBanner';
import QuickEntryBar from '../components/QuickEntryBar';
import { colors } from '../theme/colors';
import { categoryIcon } from '../categoryIcons';

const EMPTY_SUMMARY: MonthSummary = { income: 0, expense: 0, byCategory: [] };
const HISTORY_MONTHS_COUNT = 18;

export default function HomeScreen() {
  const [month, setMonth] = useState(currentMonth());
  const [items, setItems] = useState<Transaction[]>([]);
  const [summary, setSummary] = useState<MonthSummary>(EMPTY_SUMMARY);
  const [pendingNotifications, setPendingNotifications] = useState(0);
  const [monthPickerVisible, setMonthPickerVisible] = useState(false);
  const [showReminderBanner, setShowReminderBanner] = useState(false);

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

    if (isCurrentMonth) {
      const [today, dismissed] = await Promise.all([hasEntriesToday(), isReminderDismissedToday()]);
      setShowReminderBanner(!today && !dismissed);
    } else {
      setShowReminderBanner(false);
    }
  }, [month, isCurrentMonth]);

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
          await load();
        },
      },
    ]);
  }, [load]);

  const net = summary.income - summary.expense;

  const daysForAverage = useMemo(() => {
    if (isCurrentMonth) return Math.max(1, new Date().getDate());
    const [y, m] = month.split('-').map(Number);
    return new Date(y, m, 0).getDate();
  }, [month, isCurrentMonth]);

  const dailyAverage = summary.expense / daysForAverage;
  const transactionsCount = items.length;
  const largestExpense = useMemo(
    () => items.filter((t) => t.type === 'expense').reduce((max, t) => Math.max(max, t.amount), 0),
    [items],
  );

  return (
    <>
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={items}
      keyExtractor={(t) => String(t.id)}
      ListHeaderComponent={
        <View>
          <QuickEntryBar />

          <Pressable
            onPress={() => setMonthPickerVisible(true)}
            style={({ pressed }) => [styles.monthSelector, pressed && styles.pressed]}
          >
            <Text style={styles.monthSelectorText}>
              {isCurrentMonth ? `This month (${monthLabel(month)})` : monthLabel(month)}
            </Text>
            <Text style={styles.monthSelectorChevron}>▾</Text>
          </Pressable>

          {showReminderBanner ? (
            <ReminderBanner
              onAddNow={() => router.push('/add')}
              onDismiss={async () => {
                setShowReminderBanner(false);
                await dismissReminderForToday();
              }}
            />
          ) : null}

          <View style={styles.heroCard}>
            <Text style={styles.heroLabel}>Spent this month</Text>
            <Text style={styles.heroAmount} numberOfLines={1} adjustsFontSizeToFit>
              {formatMoney(summary.expense)}
            </Text>
            <View style={styles.heroSubRow}>
              <Text style={styles.heroSub}>Income {formatMoney(summary.income)}</Text>
              <Text style={styles.heroSub}>·</Text>
              <Text style={[styles.heroSub, { color: net >= 0 ? '#C9F7DB' : '#FFD2CC' }]}>
                Net {formatMoney(net)}
              </Text>
            </View>

            <View style={styles.heroStatsRow}>
              <HeroStat label="Daily Average" value={formatMoney(dailyAverage)} />
              <HeroStat label="Transactions" value={String(transactionsCount)} />
              <HeroStat label="Largest Expense" value={formatMoney(largestExpense)} />
            </View>
          </View>

          {summary.byCategory.length > 0 && (
            <View style={styles.panel}>
              <Text style={styles.panelTitle}>Spending by category</Text>
              {summary.byCategory.map((c) => {
                const pct = summary.expense > 0 ? (c.total / summary.expense) * 100 : 0;
                return (
                  <View key={c.category} style={styles.barRow}>
                    <Text style={styles.barIcon}>{categoryIcon(c.category)}</Text>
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

          <Pressable onPress={() => router.push('/add')} style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}>
            <Text style={styles.primaryText}>+ Add income or expense</Text>
          </Pressable>

          <Text style={styles.sectionHeading}>Latest</Text>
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
      ) : (
        <View style={[styles.rowThumb, styles.rowThumbIcon]}>
          <Text style={styles.rowThumbIconText}>{categoryIcon(transaction.category)}</Text>
        </View>
      )}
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
        style={[styles.rowAmount, { color: transaction.type === 'income' ? colors.incomeGreen : colors.expenseRed }]}
      >
        {transaction.type === 'income' ? '+' : '-'}
        {formatMoney(transaction.amount)}
      </Text>
    </Pressable>
  );
});

function HeroStat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.heroStat}>
      <Text style={styles.heroStatValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.heroStatLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.screenBg },
  content: { padding: 16 },
  monthSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.cardBg,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
    shadowColor: colors.primary,
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  monthSelectorText: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  monthSelectorChevron: { fontSize: 14, color: colors.textSecondary },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(23,22,43,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  monthPickerCard: {
    backgroundColor: colors.cardBg,
    borderRadius: 16,
    width: '100%',
    maxHeight: '70%',
    paddingVertical: 8,
  },
  monthOption: { paddingHorizontal: 20, paddingVertical: 12 },
  monthOptionActive: { backgroundColor: colors.trackBg },
  monthOptionText: { fontSize: 15, color: colors.primary, fontWeight: '600' },
  monthOptionTextActive: { color: colors.textPrimary },
  monthHistoryLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 4,
  },
  heroCard: {
    backgroundColor: colors.primary,
    borderRadius: 20,
    padding: 20,
    marginBottom: 14,
    shadowColor: colors.primary,
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  heroLabel: { color: colors.onPrimaryMuted, fontSize: 13, fontWeight: '600' },
  heroAmount: { color: colors.onPrimary, fontSize: 34, fontWeight: '800', marginTop: 4 },
  heroSubRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  heroSub: { color: colors.onPrimaryMuted, fontSize: 12, fontWeight: '600' },
  heroStatsRow: {
    flexDirection: 'row',
    marginTop: 18,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 14,
    paddingVertical: 12,
  },
  heroStat: { flex: 1, alignItems: 'center', gap: 2 },
  heroStatValue: { color: colors.onPrimary, fontSize: 14, fontWeight: '700' },
  heroStatLabel: { color: colors.onPrimaryMuted, fontSize: 10, marginTop: 2, textAlign: 'center' },
  panel: {
    backgroundColor: colors.cardBg,
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    shadowColor: colors.primary,
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  panelTitle: { fontWeight: '700', marginBottom: 10, color: colors.textPrimary, fontSize: 15 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 6 },
  barIcon: { fontSize: 16 },
  barLabel: { width: 72, fontSize: 13, color: colors.textPrimary, fontWeight: '500' },
  barTrack: { flex: 1, height: 8, backgroundColor: colors.trackBg, borderRadius: 4, overflow: 'hidden' },
  barFill: { height: 8, backgroundColor: colors.primary, borderRadius: 4 },
  barValue: { fontSize: 12, color: colors.textSecondary, minWidth: 70, textAlign: 'right', fontWeight: '600' },
  primaryBtn: {
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginBottom: 6,
    shadowColor: colors.primary,
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  primaryText: { color: colors.onPrimary, fontWeight: '700', fontSize: 16 },
  pressed: { opacity: 0.7 },
  sectionHeading: { fontSize: 14, fontWeight: '700', color: colors.textPrimary, marginTop: 18, marginBottom: 8 },
  notifBanner: {
    backgroundColor: colors.trackBg,
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.primaryLight,
  },
  notifBannerText: { color: colors.primaryDark, fontWeight: '600', fontSize: 13 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.cardBg,
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
    shadowColor: colors.primary,
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  rowThumb: { width: 40, height: 40, borderRadius: 10, marginRight: 10, backgroundColor: colors.trackBg },
  rowThumbPdf: { alignItems: 'center', justifyContent: 'center' },
  rowThumbPdfText: { fontSize: 9, fontWeight: '700', color: colors.textSecondary },
  rowThumbIcon: { alignItems: 'center', justifyContent: 'center' },
  rowThumbIconText: { fontSize: 18 },
  rowTitle: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  rowMeta: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  rowAmount: { fontSize: 15, fontWeight: '700', marginLeft: 8 },
  empty: { textAlign: 'center', color: colors.textSecondary, marginTop: 24 },
});
