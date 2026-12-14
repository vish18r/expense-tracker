import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { Alert, SectionList, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import ReanimatedSwipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { deleteTransaction, listRecentTransactions, monthSummary, type Transaction } from '../db';
import { currentMonth, formatMoney, monthLabel } from '../format';
import { syncNow } from '../sync';
import { colors } from '../theme/colors';
import { groupByDay } from '../utils/groupByDay';
import TxRow from '../components/home/TxRow';
import PressableScale from '../ui/PressableScale';
import Skeleton from '../ui/Skeleton';
import Stagger from '../ui/Stagger';
import { haptic } from '../ui/motion';

type Filter = 'all' | 'income' | 'expense' | 'Bills' | 'Shopping';
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'income', label: 'Income' },
  { key: 'expense', label: 'Expense' },
  { key: 'Bills', label: 'Bills' },
  { key: 'Shopping', label: 'Shopping' },
];

const MAX_ROWS = 1000;

function applyFilter(items: Transaction[], filter: Filter, category?: string): Transaction[] {
  let out = items;
  if (category) out = out.filter((t) => t.category === category);
  if (filter === 'income' || filter === 'expense') return out.filter((t) => t.type === filter);
  if (filter === 'Bills' || filter === 'Shopping') return out.filter((t) => t.category === filter);
  return out;
}

const SwipeRow = memo(function SwipeRow({ item, onDelete }: { item: Transaction; onDelete: (t: Transaction, close: () => void) => void }) {
  const ref = useRef<SwipeableMethods>(null);
  return (
    <ReanimatedSwipeable
      ref={ref}
      friction={2}
      rightThreshold={40}
      overshootRight={false}
      renderRightActions={() => (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={`Delete ${item.category} entry`}
          onPress={() => onDelete(item, () => ref.current?.close())}
          style={styles.deleteAction}
        >
          <Ionicons name="trash-outline" size={22} color={colors.white} />
          <Text style={styles.deleteText}>Delete</Text>
        </PressableScale>
      )}
    >
      <TxRow transaction={item} />
    </ReanimatedSwipeable>
  );
});

export default function TransactionsScreen() {
  const params = useLocalSearchParams<{ category?: string }>();
  const category = typeof params.category === 'string' && params.category ? params.category : undefined;
  const [all, setAll] = useState<Transaction[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [income, setIncome] = useState(0);
  const [expense, setExpense] = useState(0);
  const [loading, setLoading] = useState(true);
  const month = currentMonth();

  const load = useCallback(async () => {
    try {
      await syncNow();
    } catch {
      // Show local data even if sync fails.
    }
    const [rows, sum] = await Promise.all([listRecentTransactions(MAX_ROWS), monthSummary(month)]);
    setAll(rows);
    setIncome(sum.income);
    setExpense(sum.expense);
    setLoading(false);
  }, [month]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const sections = useMemo(() => groupByDay(applyFilter(all, filter, category)), [all, filter, category]);

  const confirmDelete = useCallback(
    (t: Transaction, close: () => void) => {
      Alert.alert('Delete entry?', `${formatMoney(t.amount)} · ${t.category}`, [
        { text: 'Cancel', style: 'cancel', onPress: close },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            haptic.warning();
            await deleteTransaction(t.id);
            await load();
          },
        },
      ]);
    },
    [load],
  );

  return (
    <View style={styles.screen}>
      <View style={styles.top}>
        <View style={styles.navRow}>
          <PressableScale accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.navBtn}>
            <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
          </PressableScale>
          <Text style={styles.navTitle} accessibilityRole="header">Transactions</Text>
          <View style={styles.navBtn} />
        </View>

        <Stagger index={0}>
          <View style={styles.flowCard}>
            <Text style={styles.flowLabel}>{monthLabel(month)} cash flow</Text>
            <Text style={styles.flowAmount} numberOfLines={1} adjustsFontSizeToFit>
              {formatMoney(income - expense)}
            </Text>
            <View style={styles.flowTiles}>
              <View style={styles.flowTile}>
                <Text style={styles.flowTileLabel}>Income</Text>
                <Text style={styles.flowTileValue}>{formatMoney(income)}</Text>
              </View>
              <View style={styles.flowTile}>
                <Text style={styles.flowTileLabel}>Expenses</Text>
                <Text style={styles.flowTileValue}>{formatMoney(expense)}</Text>
              </View>
            </View>
          </View>
        </Stagger>

        <View style={styles.chips}>
          {FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <PressableScale
                key={f.key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  haptic.light();
                  setFilter(f.key);
                }}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{f.label}</Text>
              </PressableScale>
            );
          })}
        </View>
        {category ? (
          <PressableScale accessibilityRole="button" accessibilityLabel={`Clear ${category} filter`} onPress={() => router.setParams({ category: '' })} style={styles.catPill}>
            <Text style={styles.catPillText}>Category: {category}</Text>
            <Ionicons name="close" size={14} color={colors.primaryDark} />
          </PressableScale>
        ) : null}
      </View>

      {loading ? (
        <View style={styles.skeletons}>
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} height={48} radius={12} style={{ marginBottom: 12 }} />
          ))}
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(t) => String(t.id)}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={styles.list}
          initialNumToRender={12}
          windowSize={9}
          renderSectionHeader={({ section }) => <Text style={styles.sectionHeader}>{section.title.toUpperCase()}</Text>}
          renderItem={({ item }) => <SwipeRow item={item} onDelete={confirmDelete} />}
          ListEmptyComponent={<Text style={styles.empty}>No transactions match this filter.</Text>}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.screenBg },
  top: { paddingTop: 52, paddingHorizontal: 16 },
  navRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  navTitle: { fontSize: 17, fontWeight: '700', color: colors.textPrimary },
  flowCard: { backgroundColor: colors.ink, borderRadius: 24, padding: 18, marginTop: 14 },
  flowLabel: { color: colors.inkMuted, fontSize: 12, fontWeight: '600' },
  flowAmount: { color: colors.inkText, fontSize: 32, fontWeight: '800', marginTop: 4 },
  flowTiles: { flexDirection: 'row', gap: 8, marginTop: 14 },
  flowTile: { flex: 1, backgroundColor: colors.inkSoft, borderRadius: 14, padding: 12 },
  flowTileLabel: { color: colors.inkMuted, fontSize: 11 },
  flowTileValue: { color: colors.inkText, fontSize: 14, fontWeight: '700', marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  chip: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: colors.cardBg, alignItems: 'center', justifyContent: 'center' },
  chipActive: { backgroundColor: colors.primaryPale, borderColor: colors.primaryPale },
  chipText: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  chipTextActive: { color: colors.primaryDark },
  catPill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 12, marginTop: 4 },
  catPillText: { fontSize: 12, fontWeight: '700', color: colors.primaryDark },
  list: { paddingHorizontal: 16, paddingBottom: 40, paddingTop: 8 },
  skeletons: { padding: 16 },
  sectionHeader: { fontSize: 11, fontWeight: '700', color: colors.textSecondary, letterSpacing: 0.6, marginTop: 14, marginBottom: 4 },
  deleteAction: { width: 84, backgroundColor: colors.expenseRed, alignItems: 'center', justifyContent: 'center', gap: 2 },
  deleteText: { color: colors.white, fontSize: 11, fontWeight: '700' },
  empty: { textAlign: 'center', color: colors.textSecondary, marginTop: 32 },
});
