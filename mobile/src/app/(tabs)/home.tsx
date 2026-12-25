import {cashAfterLoans} from '../../personal';
import {usePersonalSummary,refreshPersonal} from '../../api/personal';
import {scale as typeScale} from '../../typography';
import { AppText as Text } from '../../ui/AppText';
import { withScreen, useGrid } from '../../ui/Screen';
import Overlay from '../../ui/Overlay';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import { useCallback, useMemo, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Alert, FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  allTimeTotals,
  countPendingNotificationCandidates,
  deleteTransaction,
  hasEntriesToday,
  listTransactions,
  listTransactionsBetween,
  monthSummary,
  type Transaction,
} from '../../db';
import { countCloudPending } from '../../db';
import { fetchBudgetStatus, mostAtRisk, type BudgetStatus } from '../../api/budgets';
import { currentMonth, formatMoney, monthLabel, shiftMonth, toISODate } from '../../format';
import { syncNow } from '../../sync';
import { dismissReminderForToday, isReminderDismissedToday } from '../../reminders';
import ReminderBanner from '../../components/ReminderBanner';
import QuickEntryBar from '../../components/QuickEntryBar';
import HomeHeader from '../../components/home/HomeHeader';
import { useWhoAmI } from '../../useRole';
import { greetingFor } from '../../greeting';
import { openSideMenu } from '../../sideMenuStore';
import { EmptyState } from '../../ui/kit';
import BalanceCard from '../../components/home/BalanceCard';
import WeekSpendCard from '../../components/home/WeekSpendCard';
import BudgetCard from '../../components/home/BudgetCard';
import TxRow from '../../components/home/TxRow';
import ProgressRow from '../../components/home/ProgressRow';
import Animated, { FadeOut, LinearTransition } from 'react-native-reanimated';
import BrandRefresh from '../../ui/BrandRefresh';
import { useAnimationsOn } from '../../ui/useMotionOn';
import RefreshStatus from '../../components/RefreshStatus';
import FreshHighlight from '../../ui/FreshHighlight';
import { pullToRefresh } from '../../pullRefresh';
import { getSyncSnapshot } from '../../syncStatus';
import { MOTION } from '../../motion';
import OfflineBanner from '../../components/OfflineBanner';
import SyncStatusLabel from '../../components/SyncStatusLabel';
import { refreshCount,useInbox } from '../../api/notifications';
import { useStyles, useTheme, useThemeMode } from '../../themeMode';
import type { Palette } from '../../theme';
import PressableScale from '../../ui/PressableScale';
import Skeleton from '../../ui/Skeleton';
import Stagger from '../../ui/Stagger';
import { haptic } from '../../ui/motion';

const HISTORY_MONTHS_COUNT = 18;
const RECENT_LIMIT = 6;
const WEEKDAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

type WeekData = { days: { label: string; total: number }[]; lastWeekTotal: number };
const EMPTY_WEEK: WeekData = { days: WEEKDAY.map((l) => ({ label: l, total: 0 })), lastWeekTotal: 0 };

function buildWeek(rows: Transaction[]): WeekData {
  const now = new Date();
  const dayIso = (offset: number) => toISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset));
  const totals = new Map<string, number>();
  for (const t of rows) {
    if (t.type === 'expense') totals.set(t.date, (totals.get(t.date) ?? 0) + t.amount);
  }
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    days.push({ label: WEEKDAY[d.getDay()], total: totals.get(toISODate(d)) ?? 0 });
  }
  let lastWeekTotal = 0;
  for (let i = 7; i <= 13; i++) lastWeekTotal += totals.get(dayIso(i)) ?? 0;
  return { days, lastWeekTotal };
}

function HomeScreen() {
  const who = useWhoAmI();
  const greeting = greetingFor(who.name, new Date().getHours());
  const personalSummary=usePersonalSummary();
  const grid = useGrid();
  const safe=useSafeAreaInsets();
  const { resolvedDark } = useThemeMode();
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const [month, setMonth] = useState(currentMonth());
  const [recent, setRecent] = useState<Transaction[]>([]);
  const [income, setIncome] = useState(0);
  const [expense, setExpense] = useState(0);
  const [previous, setPrevious] = useState({ income: 0, expense: 0 });
  const [balance, setBalance] = useState(0);
  const [week, setWeek] = useState<WeekData>(EMPTY_WEEK);
  const [budget, setBudget] = useState<BudgetStatus | null>(null);
  const unread = useInbox().count;
  const [pendingNotifications, setPendingNotifications] = useState(0);
  const [cloudPending, setCloudPending] = useState(0);
  const [showReminderBanner, setShowReminderBanner] = useState(false);
  const [monthPickerVisible, setMonthPickerVisible] = useState(false);
  const [localError,setLocalError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [freshIds, setFreshIds] = useState<Set<string>>(() => new Set());
  const seenIds = useRef<Set<string> | null>(null);
  const reduceMotion = !useAnimationsOn();
  const thisMonth = currentMonth();
  const isCurrentMonth = month === thisMonth;

  const historyMonths = useMemo(
    () => Array.from({ length: HISTORY_MONTHS_COUNT }, (_, i) => shiftMonth(thisMonth, -(i + 1))),
    [thisMonth],
  );

  const generation=useRef(0);
  const load = useCallback(async ({ sync = true }: { sync?: boolean } = {}) => {
    const id=++generation.current;
    const pendingSync=sync?syncNow().catch(()=>{}):null;
    async function showLocal(){
      const now = new Date();
      const from = toISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 13));
      const [tx, sum, prevSum, totals, weekRows, pending, cloud] = await Promise.all([
        listTransactions(month, '', RECENT_LIMIT),
        monthSummary(month),
        monthSummary(shiftMonth(month, -1)),
        allTimeTotals(),
        listTransactionsBetween(from, toISODate(now)),
        countPendingNotificationCandidates(),
        countCloudPending(),
      ]);
      if(id!==generation.current)return;
      setCloudPending(cloud);
      setRecent(tx);
      // Rows added since the last load get a short highlight (the first load highlights nothing).
      const ids = new Set(tx.map((t) => String(t.id)));
      if (seenIds.current) {
        const added = [...ids].filter((id) => !seenIds.current!.has(id));
        if (added.length > 0) {
          setFreshIds(new Set(added));
          setTimeout(() => setFreshIds(new Set()), 1500);
        }
      }
      seenIds.current = ids;
      setIncome(sum.income);
      setExpense(sum.expense);
      setPrevious({ income: prevSum.income, expense: prevSum.expense });
      setBalance(totals.income - totals.expense);
      setWeek(buildWeek(weekRows));
      setPendingNotifications(pending);
      setLoading(false);

      if (isCurrentMonth) {
        const [today, dismissed] = await Promise.all([hasEntriesToday(), isReminderDismissedToday()]);
        if(id!==generation.current)return;
        setShowReminderBanner(!today && !dismissed);
      } else {
        setShowReminderBanner(false);
      }

    }
    const display = async () => {
      try {
        await showLocal();
        if (id===generation.current) setLocalError(null);
      } catch {
        if (id===generation.current) {
          setLoading(false);
          setLocalError('Local data unavailable. Pull down to retry.');
        }
      }
    };
    await display();
    if(pendingSync){
      await pendingSync;
      if(id!==generation.current)return;
      await display();
    }
    if(id!==generation.current)return;
    // Server-backed extras: each is optional and silently hidden when offline.
    fetchBudgetStatus(month).then((b) => {if(id===generation.current)setBudget(mostAtRisk(b))}).catch(() => {if(id===generation.current)setBudget(null)});
    void refreshCount().catch(()=>{});
  }, [month, isCurrentMonth]);

  // Reload whenever this screen comes into focus (e.g. after saving an entry)
  useFocusEffect(
    useCallback(() => {
      void load();
      return ()=>{generation.current++};
    }, [load]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    if(personalSummary!==undefined)void refreshPersonal().catch(()=>{});
    const result = await pullToRefresh({
      sync: syncNow,
      reload: () => load({ sync: false }),
      readStatus: getSyncSnapshot,
    });
    setRefreshError(result.ok ? null : result.reason);
    setRefreshing(false);
  }, [load]);

  const confirmDelete = useCallback(
    (t: Transaction) => {
      Alert.alert('Delete entry?', `${formatMoney(t.amount)} · ${t.category}`, [
        { text: 'Cancel', style: 'cancel' },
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

  const header = (
    <View>
      <StatusBar style={resolvedDark ? 'light' : 'dark'} />
      <View style={styles.band}>
        <HomeHeader unread={unread} pending={pendingNotifications} onMenu={openSideMenu} />
        <Text style={styles.greeting} accessibilityRole="header">{greeting}</Text>
        {cloudPending > 0 ? (
          <Text style={styles.cloudStatus} accessibilityLiveRegion="polite">{cloudPending} pending</Text>
        ) : null}
        <SyncStatusLabel warningsOnly />
        {loading ? (
          <Skeleton height={170} radius={24} style={{ marginTop: 16 }} />
        ) : (
          <Stagger index={0}>
            <BalanceCard
              beforeLoans={personalSummary===null}
              balance={cashAfterLoans(balance,personalSummary)}
              income={income}
              expense={expense}
              monthTitle={isCurrentMonth ? 'This month' : monthLabel(month)}
              onPressMonth={() => setMonthPickerVisible(true)}
            />
          </Stagger>
        )}
      </View>

      <View style={styles.body}>
        <QuickEntryBar />

        {showReminderBanner ? (
          <ReminderBanner
            onAddNow={() => router.push('/add')}
            onDismiss={async () => {
              setShowReminderBanner(false);
              await dismissReminderForToday();
            }}
          />
        ) : null}

        {loading ? (
          <>
            <Skeleton height={130} radius={20} style={{ marginTop: 14 }} />
            <Skeleton height={90} radius={20} style={{ marginTop: 14 }} />
          </>
        ) : (
          <>
            <Stagger index={1}>
              <ProgressRow income={income} expense={expense} previousIncome={previous.income} previousExpense={previous.expense} />
            </Stagger>
            <Stagger index={2}>
              <WeekSpendCard days={week.days} lastWeekTotal={week.lastWeekTotal} />
            </Stagger>
            {budget ? (
              <Stagger index={3}>
                <BudgetCard budget={budget} />
              </Stagger>
            ) : null}
          </>
        )}



        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle} accessibilityRole="header">Transactions</Text>
          <PressableScale accessibilityRole="link" accessibilityLabel="See all transactions" onPress={() => router.push('/transactions')} style={styles.seeAll}>
            <Text style={styles.seeAllText}>See all</Text>
            <Ionicons name="arrow-forward" size={14} color={colors.primary} />
          </PressableScale>
        </View>
      </View>
    </View>
  );

  return (
    <>
      <OfflineBanner />
      <BrandRefresh visible={refreshing} />
      <View style={{height:safe.top}}/>
      <FlatList
        style={styles.screen}
        contentContainerStyle={[styles.content,{paddingBottom:grid.tabBottom}]}
        data={loading ? [] : recent}
        keyExtractor={(t) => String(t.id)}
        ListHeaderComponent={
          <View>
            {localError || refreshError ? <RefreshStatus error={localError ?? refreshError} /> : null}
            {header}
          </View>
        }
        extraData={freshIds}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="transparent" colors={['transparent']} />}
        renderItem={({ item }) => (
          // Deleted rows fade out and the list closes the gap; reduce motion turns both off.
          <Animated.View
            style={styles.rowWrap}
            exiting={reduceMotion ? undefined : FadeOut.duration(MOTION.fast)}
            layout={reduceMotion ? undefined : LinearTransition.duration(MOTION.base)}
          >
            <FreshHighlight active={freshIds.has(String(item.id))} />
            <TxRow transaction={item} onLongPress={confirmDelete} onSwipeDelete={confirmDelete} />
          </Animated.View>
        )}
        ListEmptyComponent={
          loading ? (
            <View style={styles.rowWrap}>
              <Skeleton height={44} radius={12} style={{ marginVertical: 8 }} />
              <Skeleton height={44} radius={12} style={{ marginVertical: 8 }} />
              <Skeleton height={44} radius={12} style={{ marginVertical: 8 }} />
            </View>
          ) : (
            <EmptyState icon="receipt-outline" title={`No entries yet for ${monthLabel(month)}`} body="Tap + to add your first entry." />
          )
        }
        keyboardShouldPersistTaps="handled"
        initialNumToRender={8}
        windowSize={7}
      />

      <Overlay visible={monthPickerVisible} transparent animationType="fade" onRequestClose={() => setMonthPickerVisible(false)}>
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
                  <Text style={[styles.monthOptionText, month === item && styles.monthOptionTextActive]}>{monthLabel(item)}</Text>
                </Pressable>
              )}
            />
          </Pressable>
        </Pressable>
      </Overlay>
    </>
  );
}

function QuickLink({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.link}>
      <Ionicons name={icon} size={16} color={colors.primary} />
      <Text style={styles.linkText}>{label}</Text>
    </PressableScale>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  cloudStatus: { fontSize: typeScale.caption, color: colors.textPrimary, paddingTop: 8, paddingBottom: 4 },
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: 0 },
  band: { paddingTop: 8, paddingHorizontal: 20, paddingBottom: 0 },
  body: { paddingHorizontal: 20, paddingTop: 12 },
  rowWrap: { paddingHorizontal: 20, backgroundColor: colors.cardBg, marginHorizontal: 20 },
  notifBanner: { backgroundColor: colors.trackBg, borderRadius: 14, padding: 12, marginTop: 8, borderWidth: 1, borderColor: colors.primaryLight },
  notifBannerText: { color: colors.primaryDark, fontWeight: '600', fontSize: typeScale.caption },
  links: { gap: 8, paddingVertical: 14 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: colors.cardBg },
  linkText: { fontSize: typeScale.caption, fontWeight: '600', color: colors.textPrimary },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4, marginBottom: 4 },
  sectionTitle: { fontSize: typeScale.heading, fontWeight: '700', color: colors.textPrimary },
  greeting: { fontSize: typeScale.title, fontWeight: '700', color: colors.textPrimary, paddingHorizontal: 4, marginTop: 4 },
  seeAll: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: 4 },
  seeAllText: { fontSize: typeScale.caption, fontWeight: '600', color: colors.primary },
  empty: { textAlign: 'center', color: colors.textSecondary, marginTop: 24 },
  modalBackdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', alignItems: 'center', padding: 24 },
  monthPickerCard: { backgroundColor: colors.cardBg, borderRadius: 16, width: '100%', maxHeight: '70%', paddingVertical: 8 },
  monthOption: { paddingHorizontal: 20, paddingVertical: 14, minHeight: 48 },
  monthOptionActive: { backgroundColor: colors.trackBg },
  monthOptionText: { fontSize: typeScale.body, color: colors.primary, fontWeight: '600' },
  monthOptionTextActive: { color: colors.textPrimary },
  monthHistoryLabel: { fontSize: typeScale.caption, fontWeight: '700', color: colors.textSecondary, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 4 },
});

export default withScreen(HomeScreen, { keyboard:true });
