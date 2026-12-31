import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { space } from '../ui/designTokens';
import { withScreen, ScreenHeader, HeaderTitle } from '../ui/Screen';
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { Alert, SectionList, StyleSheet, View } from 'react-native';
import Chip from '../ui/Chip';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ReanimatedSwipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { deleteTransaction, listRecentTransactions, listTransactionsBetween, monthSummary, type Transaction } from '../db';
import { currentMonth, formatMoney, monthLabel, todayISO } from '../format';
import { syncNow } from '../sync';
import { useStyles, useTheme } from '../themeMode';
import { fonts, type Palette } from '../theme';
import { groupByDay } from '../utils/groupByDay';
import TxRow from '../components/home/TxRow';
import PressableScale from '../ui/PressableScale';
import Skeleton from '../ui/Skeleton';
import Stagger from '../ui/Stagger';
import { Amount, Card, EmptyState } from '../ui/kit';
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

function applyFilter(items: Transaction[], filter: Filter, category?: string, type?: 'income' | 'expense' | null, exclude: string[] = []): Transaction[] {
  let out = items;
  if (category) out = out.filter((t) => t.category === category);
  if (exclude.length) out = out.filter((t) => !exclude.includes(t.category));
  if (type) out = out.filter((t) => t.type === type);
  if (filter === 'income' || filter === 'expense') return out.filter((t) => t.type === filter);
  if (filter === 'Bills' || filter === 'Shopping') return out.filter((t) => t.category === filter);
  return out;
}

const SwipeRow = memo(function SwipeRow({ item, onDelete }: { item: Transaction; onDelete: (t: Transaction, close: () => void) => void }) {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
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
          <Ionicons name="trash-outline" size={22} color={colors.onButton} />
          <Text style={styles.deleteText}>Delete</Text>
        </PressableScale>
      )}
    >
      <TxRow transaction={item} />
    </ReanimatedSwipeable>
  );
});

function TransactionsScreen() {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ payment?:string; query?:string; category?: string; type?: string; from?: string; to?: string; label?: string; exclude?: string }>();
  const category = typeof params.category === 'string' && params.category ? params.category : undefined;
  // Opened from a dashboard bar: show that category (or the 'Other' bucket) for the same date range as the bar.
  const rangeFrom = typeof params.from === 'string' && params.from ? params.from : null;
  const rangeTo = typeof params.to === 'string' && params.to ? params.to : todayISO();
  const scoped = rangeFrom !== null;
  const typeParam = params.type === 'income' || params.type === 'expense' ? params.type : null;
  const excluded = typeof params.exclude === 'string' && params.exclude ? params.exclude.split('|') : [];
  const rangeLabel = typeof params.label === 'string' ? params.label : '';
  const [all, setAll] = useState<Transaction[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [income, setIncome] = useState(0);
  const [expense, setExpense] = useState(0);
  const [loading, setLoading] = useState(true);
  const month = currentMonth();

  const generation=useRef(0);
  const load = useCallback(async () => {
    const id=++generation.current;
    const pendingSync=syncNow().catch(()=>{});
    async function showLocal(){
      const [rows, sum] = await Promise.all([
        scoped && rangeFrom ? listTransactionsBetween(rangeFrom, rangeTo) : listRecentTransactions(MAX_ROWS),
        monthSummary(month),
      ]);
      if(id!==generation.current)return;
      const matched=rows.filter(row=>(!params.payment||row.payment===params.payment)&&
        (!params.query||(row.category+' '+row.note).toLowerCase().includes(params.query.toLowerCase())));
      setAll(matched);
      // Scoped (a category or type was tapped): the boxes count only the rows this screen is filtered to.
      const scopedRows = applyFilter(matched, 'all', category, typeParam, excluded);
      const flow = scoped
        ? { income: scopedRows.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0), expense: scopedRows.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0) }
        : sum;
      setIncome(flow.income);
      setExpense(flow.expense);
      setLoading(false);
    }
    await showLocal();
    await pendingSync;
    if(id===generation.current)await showLocal();
  }, [month, scoped, rangeFrom, rangeTo, params.payment, params.query, category, typeParam, excluded.join('|')]);

  useFocusEffect(
    useCallback(() => {
      void load();
      return ()=>{generation.current++};
    }, [load]),
  );

  const shown = useMemo(() => applyFilter(all, filter, category, typeParam, excluded), [all, filter, category, typeParam, excluded.join('|')]);
  const sections = useMemo(() => groupByDay(shown), [shown]);
  const shownTotal = useMemo(() => shown.reduce((s, t) => s + t.amount, 0), [shown]);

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

  const net = income - expense;
  const headerTitle = scoped ? `${category ?? (excluded.length ? 'Other' : 'All')}${typeParam ? ' · ' + (typeParam === 'expense' ? 'Expense' : 'Income') : ''}` : `${monthLabel(month)} cash flow`;
  const headerSub = scoped ? rangeLabel : '';

  return (
    <View style={styles.screen}>
      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <ScreenHeader style={[styles.navRow,{paddingHorizontal:0}]}>
          <PressableScale accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.navBtn}>
            <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
          </PressableScale>
          <HeaderTitle>Transactions</HeaderTitle>
          <View style={styles.navBtn} />
        </ScreenHeader>

        <Stagger index={0}>
          <Card style={styles.flowCard}>
            <Text style={styles.flowLabel}>{headerTitle}</Text>
            {headerSub ? <Text style={styles.flowLabel}>{headerSub}</Text> : null}
            <Text style={styles.flowAmount} numberOfLines={1} adjustsFontSizeToFit>
              {formatMoney(scoped ? shownTotal : net)}
            </Text>
            <View style={styles.flowTiles}>
              <View style={styles.flowTile}>
                <Text style={styles.flowTileLabel}>Income</Text>
                <Amount kind="income" text={formatMoney(income)} />
              </View>
              <View style={styles.flowTile}>
                <Text style={styles.flowTileLabel}>Expenses</Text>
                <Amount kind="expense" text={formatMoney(expense)} />
              </View>
            </View>
          </Card>
        </Stagger>

        <View style={styles.chips}>
          {FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <Chip key={f.key} label={f.label} selected={active} onPress={() => { haptic.light(); setFilter(f.key); }} />
            );
          })}
        </View>
        {category ? (
          <PressableScale accessibilityRole="button" accessibilityLabel={`Clear ${category} filter`} onPress={() => router.setParams({ category: '' })} style={styles.catPill}>
            <Text style={styles.catPillText}>Category: {category}</Text>
            <Ionicons name="close" size={14} color={colors.primaryPressed} />
          </PressableScale>
        ) : null}
      </View>

      {loading ? (
        <View style={styles.skeletons}>
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} height={56} radius={16} style={{ marginBottom: 12 }} />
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
          showsVerticalScrollIndicator={false}
          renderSectionHeader={({ section }) => <Text style={styles.sectionHeader}>{section.title.toUpperCase()}</Text>}
          renderItem={({ item }) => <SwipeRow item={item} onDelete={confirmDelete} />}
          ListEmptyComponent={<EmptyState icon="receipt-outline" title="No transactions match this filter." />}
        />
      )}
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  top: { paddingHorizontal: 20 },
  navRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: 'center', justifyContent: 'center' },
  navTitle: { fontWeight: fonts.semiBold, fontSize: typeScale.heading, color: colors.textPrimary },
  flowCard: { marginTop: space.sm, padding: 20 },
  flowLabel: { fontWeight: fonts.medium, color: colors.textSecondary, fontSize: typeScale.caption },
  flowAmount: { fontWeight: fonts.bold, color: colors.textPrimary, fontSize: typeScale.display, marginTop: space.xxs, fontVariant: ['tabular-nums'] },
  flowTiles: { flexDirection: 'row', gap: space.xs, marginTop: space.sm },
  flowTile: { flex: 1, backgroundColor: colors.surface, borderRadius: 16, padding: 12, gap: space.xxs },
  flowTileLabel: { fontWeight: fonts.regular, color: colors.textSecondary, fontSize: typeScale.caption },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginTop: space.sm },
  catPill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 20, marginTop: space.xxs, borderRadius: 999, backgroundColor: colors.primaryPale },
  catPillText: { fontWeight: fonts.semiBold, fontSize: typeScale.caption, color: colors.primaryPressed },
  list: { paddingHorizontal: 20, paddingBottom: space.md, paddingTop: space.xs },
  skeletons: { padding: space.sm },
  sectionHeader: { fontWeight: fonts.semiBold, fontSize: typeScale.caption, color: colors.textSecondary, letterSpacing: 0.6, marginTop: space.sm, marginBottom: space.xxs },
  deleteAction: { width: 84, backgroundColor: colors.expenseFill, alignItems: 'center', justifyContent: 'center', gap: space.xxs, borderRadius: 16 },
  deleteText: { color: colors.onButton, fontSize: typeScale.caption, fontWeight: fonts.semiBold },
});

export default withScreen(TransactionsScreen, { bottom:true });
