import {scale as typeScale} from '../../typography';
import { AppText as Text } from '../../ui/AppText';
import { space } from '../../ui/designTokens';
import { withScreen, useGrid, ScreenHeader, HeaderTitle } from '../../ui/Screen';
import DonutChart from '../../components/insights/DonutChart';
import { categoryStyle } from '../../categoryStyle';
import BrandRefresh from '../../ui/BrandRefresh';
import {Highlight} from '../../components/SearchBar';
import {matcher} from '../../search';
import { useCallback, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isLoggedIn } from '../../api/client';
import { insightReader, categoryComparison, dailyBreakdown, fetchInsights, localInsights, type DayBreakdown, type InsightsData, type InsightType } from '../../api/insights';
import GroupedBarChart, { type GroupedRow } from '../../components/insights/GroupedBarChart';
import { syncNow } from '../../sync';
import { getSyncSnapshot } from '../../syncStatus';
import { pullToRefresh } from '../../pullRefresh';
import RefreshStatus from '../../components/RefreshStatus';
import LineChart from '../../components/insights/LineChart';
import SegmentedControl from '../../components/insights/SegmentedControl';
import RangeChips from '../../components/insights/RangeChips';
import CategoryBar from '../../components/insights/CategoryBar';
import { formatMoney, todayISO } from '../../format';
import { useStyles, useTheme } from '../../themeMode';
import { fonts, type Palette } from '../../theme';
import { Amount, Card, EmptyState } from '../../ui/kit';
import AnimatedNumber from '../../ui/AnimatedNumber';
import PressableScale from '../../ui/PressableScale';
import Skeleton from '../../ui/Skeleton';
import Stagger from '../../ui/Stagger';
import HamburgerButton from '../../components/HamburgerButton';
import RoleGuard from '../../components/RoleGuard';
import { rangeStartISO, type InsightRange } from '../../utils/chartBuckets';

const DAY_LIMIT = 60;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Tue 16 Dec" (or "Today" / "Yesterday") from a YYYY-MM-DD string. */
function dayLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (iso === todayISO()) return 'Today';
  if (date.getTime() === yesterday.getTime()) return 'Yesterday';
  return `${WEEKDAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

const RANGE_TITLE: Record<InsightRange, string> = {
  '7D': 'Last 7 days',
  '1M': 'Last 30 days',
  '3M': 'Last 3 months',
  '1Y': 'Last 12 months',
  ALL: 'All time',
};

/**
 * Syncs local changes first, then asks the server -- but only trusts the server's numbers when the sync
 * fully succeeded and nothing is waiting. Otherwise the server is missing local edits/deletes, so the
 * on-device numbers (the source of truth) are kept. Returns null in that case.
 */
async function fetchFresh(t: InsightType, r: InsightRange, sync: boolean): Promise<InsightsData | null> {
  try {
    if (!(await isLoggedIn())) return null;
    if (sync) await syncNow().catch(() => {});
    const snap = getSyncSnapshot();
    if (snap.state !== 'synced' || snap.pendingCount > 0) return null;
    return await fetchInsights(t, r);
  } catch {
    return null;
  }
}

function InsightsScreenInner() {
  const grid = useGrid();
  const query = '';
  const matches=matcher(query);
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const [type, setType] = useState<InsightType>('EXPENSE');
  const [range, setRange] = useState<InsightRange>('3M');
  const [data, setData] = useState<InsightsData | null>(null);
  const [days, setDays] = useState<DayBreakdown[]>([]);
  const [compare, setCompare] = useState<GroupedRow[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [failed,setFailed] = useState(false);
  const [online,setOnline] = useState(true);
  const requestId = useRef(0);

  const load = useCallback(async (t: InsightType, r: InsightRange, sync = true) => {
    const read = insightReader();
    setFailed(false);
    const id = ++requestId.current;
    // Show on-device numbers immediately, then upgrade to the server's once it answers.
    const local = await localInsights(t, r, read).catch(() => null);
    if (id === requestId.current && local) setData(local);
    const perDay = await dailyBreakdown(t, r, read).catch(() => [] as DayBreakdown[]);
    if (id === requestId.current) setDays(perDay.slice(0, DAY_LIMIT));
    const cmp = await categoryComparison(t, r, read).catch(() => [] as GroupedRow[]);
    if (id === requestId.current) setCompare(cmp);
    if (id !== requestId.current) return;
    const fresh = await fetchFresh(t, r, sync);
    // Offline means the server could not be reached. The phone's network flag alone is unreliable
    // (it can report offline while the app reaches the server), so a successful server answer or
    // a completed sync counts as online.
    const snap = getSyncSnapshot();
    if (id === requestId.current) setOnline(fresh !== null || snap.state === 'synced');
    if (id === requestId.current && !fresh && !local) setFailed(true);
    if (id === requestId.current && fresh) setData(fresh);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load(type, range);
      return () => { requestId.current++; };
    }, [load, type, range]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    const result = await pullToRefresh({
      sync: syncNow,
      reload: () => load(type, range, false),
      readStatus: getSyncSnapshot,
    });
    setRefreshError(result.ok ? null : result.reason);
    setRefreshing(false);
  };

  const accent = colors.primary;
  const isOffline = !online;
  const pending = getSyncSnapshot().pendingCount;

  return (
    <View style={styles.screen}>
      <ScreenHeader style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <HamburgerButton />
        <HeaderTitle>Insights</HeaderTitle>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Notifications"
          onPress={() => router.push('/notifications')}
          style={styles.iconBtn}
        >
          <Ionicons name="notifications-outline" size={22} color={colors.textPrimary} />
        </PressableScale>
      </ScreenHeader>

      <BrandRefresh visible={refreshing} />
      <ScrollView
        contentContainerStyle={[styles.content,{paddingBottom:grid.tabBottom}]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="transparent" colors={['transparent']} />}
        showsVerticalScrollIndicator={false}
      >
        <RefreshStatus error={failed ? "Pull down to retry." : refreshError} />
        <Stagger index={0}>
          <SegmentedControl
            options={[
              { value: 'EXPENSE', label: 'Expense' },
              { value: 'INCOME', label: 'Income' },
            ]}
            value={type}
            onChange={setType}
          />
        </Stagger>

        <Stagger index={1} style={styles.totalBlock}>
          <Text style={styles.rangeTitle}>{RANGE_TITLE[range]}</Text>
          {data ? (
            <AnimatedNumber
              value={data.total}
              format={formatMoney}
              style={styles.total}
              accessibilityLabel={`Total ${formatMoney(data.total)}`}
            />
          ) : (
            failed ? null : <Skeleton width={180} height={40} radius={10} />
          )}
          {isOffline ? <Text style={styles.offline}>{pending > 0 ? `Showing data stored on this phone (${pending} change${pending > 1 ? 's' : ''} not synced yet)` : 'Offline — showing data stored on this phone'}</Text> : null}
        </Stagger>

        <Stagger index={2}>
          <Card style={styles.chartCard}>
            {data ? <LineChart points={data.series} color={accent} /> : failed ? null : <Skeleton height={190} radius={16} />}
          </Card>
        </Stagger>

        <Stagger index={3}>
          <RangeChips value={range} onChange={setRange} />
        </Stagger>

        <Stagger index={4}>
          <Text style={styles.sectionTitle}>{type === 'EXPENSE' ? 'Spending by category' : 'Income by category'}</Text>
        </Stagger>

        {data && data.categories.length > 0 ? (
          <DonutChart
            slices={data.categories.slice(0, 6).map((c) => ({ label: c.category, value: c.amount, color: categoryStyle(c.category).color }))}
          />
        ) : null}
        {data ? (
          data.categories.length > 0 ? (
            data.categories.map((c, i) => (
              <CategoryBar query={query}
                key={`${type}-${range}-${c.category}`}
                category={c.category}
                amount={c.amount}
                percent={c.percent}
                index={i}
                onPress={() => router.push({ pathname: '/transactions', params: {
                  ...(c.category === 'Other'
                    ? { exclude: data.categories.map((x) => x.category).filter((n) => n !== 'Other').join('|') }
                    : { category: c.category }),
                  type: type === 'EXPENSE' ? 'expense' : 'income',
                  from: rangeStartISO(range) ?? '1900-01-01',
                  to: todayISO(),
                  label: RANGE_TITLE[range],
                } })}
              />
            ))
          ) : (
            <EmptyState icon="bar-chart-outline" title={`No ${type === 'EXPENSE' ? 'spending' : 'income'} recorded in this range.`} />
          )
        ) : (
          failed ? null : [0, 1, 2].map((i) => <Skeleton key={i} height={64} radius={16} style={{ marginBottom: 10 }} />)
        )}

        {compare.length > 0 ? (
          <Stagger index={5}>
            <Card style={styles.chartCard}>
              <Text style={styles.sectionTitle}>This period vs before</Text>
              <View style={{ height: 12 }} />
              <GroupedBarChart rows={compare} currentLabel="This period" previousLabel="Previous period" />
            </Card>
          </Stagger>
        ) : null}

        <Stagger index={6}>
          <Text style={styles.sectionTitle}>Day by day</Text>
        </Stagger>

        {days.length === 0 ? (
          data ? <EmptyState icon="bar-chart-outline" title={`No ${type === 'EXPENSE' ? 'spending' : 'income'} on any day in this range.`} /> : null
        ) : (
          days.filter(d=>d.categories.some(c=>matches(c.category,c.amount,d.date))).map((day) => (
            <Card key={day.date} style={styles.dayCard}>
              <View style={styles.dayHeader}>
                <Text style={styles.dayDate}>{dayLabel(day.date)}</Text>
                <Amount text={formatMoney(day.total)} kind={type === 'INCOME' ? 'income' : 'expense'} />
              </View>
              <View style={styles.dayChips}>
                {day.categories.map((c) => (
                  <Text key={c.category} style={styles.dayChip}>
                    <Highlight text={c.category} query={query}/> {formatMoney(c.amount)}
                  </Text>
                ))}
              </View>
            </Card>
          ))
        )}
        {days.length >= DAY_LIMIT ? <Text style={styles.offline}>Showing the latest {DAY_LIMIT} days.</Text> : null}
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: space.xs },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontWeight: fonts.bold, fontSize: typeScale.title, color: colors.textPrimary },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: 20, paddingBottom: 0, gap: space.sm },
  totalBlock: { gap: space.xxs },
  rangeTitle: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary },
  total: { fontWeight: fonts.bold, fontSize: typeScale.display, color: colors.textPrimary, fontVariant: ['tabular-nums'] },
  offline: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.expense },
  chartCard: { overflow: 'hidden' },
  sectionTitle: { fontWeight: fonts.semiBold, fontSize: typeScale.heading, color: colors.textPrimary, marginTop: space.xs },
  empty: { fontWeight: fonts.regular, fontSize: typeScale.body, color: colors.textSecondary, textAlign: 'center', paddingVertical: space.md },
  dayCard: { gap: 12 },
  dayHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dayDate: { fontWeight: fonts.semiBold, fontSize: typeScale.body, color: colors.textPrimary },
  dayChips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  dayChip: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary, backgroundColor: colors.surface, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, overflow: 'hidden' },
});

function InsightsScreen() {
  return (
    <RoleGuard>
      <InsightsScreenInner />
    </RoleGuard>
  );
}

export default withScreen(InsightsScreen);
