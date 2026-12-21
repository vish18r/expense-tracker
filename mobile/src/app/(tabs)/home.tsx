import {useSafeAreaInsets} from 'react-native-safe-area-context';
import SearchResults from '../../components/SearchResults';
import { useCallback, useMemo, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Alert, FlatList, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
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
import { fetchMe } from '../../api/client';
import { fetchBudgetStatus, mostAtRisk, type BudgetStatus } from '../../api/budgets';
import { currentMonth, formatMoney, monthLabel, shiftMonth, toISODate } from '../../format';
import { syncNow } from '../../sync';
import { dismissReminderForToday, isReminderDismissedToday } from '../../reminders';
import ReminderBanner from '../../components/ReminderBanner';
import QuickEntryBar from '../../components/QuickEntryBar';
import HomeHeader from '../../components/home/HomeHeader';
import { openSideMenu } from '../../sideMenuStore';
import { EmptyState } from '../../ui/kit';
import BalanceCard from '../../components/home/BalanceCard';
import WeekSpendCard from '../../components/home/WeekSpendCard';
import BudgetCard from '../../components/home/BudgetCard';
import TxRow from '../../components/home/TxRow';
import Animated, { FadeOut, LinearTransition, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, interpolate, Extrapolation } from 'react-native-reanimated';
import BrandRefresh from '../../ui/BrandRefresh';
import { useAnimationsOn } from '../../ui/useMotionOn';
import RefreshStatus from '../../components/RefreshStatus';
import FreshHighlight from '../../ui/FreshHighlight';
import { pullToRefresh } from '../../pullRefresh';
import { getSyncSnapshot } from '../../syncStatus';
import { MOTION } from '../../motion';
import OfflineBanner from '../../components/OfflineBanner';
import SyncStatusLabel from '../../components/SyncStatusLabel';
import { hasUnreadNotifications } from '../../components/home/unread';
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

const AnimatedFlatList = Animated.createAnimatedComponent(FlatList) as unknown as typeof FlatList;

export default function HomeScreen() {
  const safe=useSafeAreaInsets();
  const [searching,setSearching]=useState(false);
  const { resolvedDark } = useThemeMode();
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const [month, setMonth] = useState(currentMonth());
  const [recent, setRecent] = useState<Transaction[]>([]);
  const [income, setIncome] = useState(0);
  const [expense, setExpense] = useState(0);
  const [balance, setBalance] = useState(0);
  const [week, setWeek] = useState<WeekData>(EMPTY_WEEK);
  const [budget, setBudget] = useState<BudgetStatus | null>(null);
  const [initials, setInitials] = useState('');
  const [unread, setUnread] = useState(false);
  const [pendingNotifications, setPendingNotifications] = useState(0);
  const [cloudPending, setCloudPending] = useState(0);
  const [showReminderBanner, setShowReminderBanner] = useState(false);
  const [monthPickerVisible, setMonthPickerVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [freshIds, setFreshIds] = useState<Set<string>>(() => new Set());
  const seenIds = useRef<Set<string> | null>(null);
  const reduceMotion = !useAnimationsOn();
  // Scroll position drives the collapsing header: it moves up and fades as the list scrolls.
  const scrollY = useSharedValue(0);
  const scrollHandler = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  const headerStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, 120], [1, 0], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(scrollY.value, [0, 120], [0, -32], Extrapolation.CLAMP) }],
  }));

  const thisMonth = currentMonth();
  const isCurrentMonth = month === thisMonth;

  const historyMonths = useMemo(
    () => Array.from({ length: HISTORY_MONTHS_COUNT }, (_, i) => shiftMonth(thisMonth, -(i + 1))),
    [thisMonth],
  );

  const load = useCallback(async ({ sync = true }: { sync?: boolean } = {}) => {
    if (sync) {
      try {
        await syncNow();
      } catch {
        // Sync failures shouldn't block showing the locally-stored data.
      }
    }
    const now = new Date();
    const from = toISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 13));
    const [tx, sum, totals, weekRows, pending, cloud] = await Promise.all([
      listTransactions(month, ''),
      monthSummary(month),
      allTimeTotals(),
      listTransactionsBetween(from, toISODate(now)),
      countPendingNotificationCandidates(),
      countCloudPending(),
    ]);
    setCloudPending(cloud);
    setRecent(tx.slice(0, RECENT_LIMIT));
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
    setBalance(totals.income - totals.expense);
    setWeek(buildWeek(weekRows));
    setPendingNotifications(pending);
    setLoading(false);

    if (isCurrentMonth) {
      const [today, dismissed] = await Promise.all([hasEntriesToday(), isReminderDismissedToday()]);
      setShowReminderBanner(!today && !dismissed);
    } else {
      setShowReminderBanner(false);
    }

    // Server-backed extras: each is optional and silently hidden when offline.
    fetchBudgetStatus(month).then((b) => setBudget(mostAtRisk(b))).catch(() => setBudget(null));
    hasUnreadNotifications().then(setUnread);
    fetchMe()
      .then((me) => setInitials(`${me.firstName?.[0] ?? ''}${me.lastName?.[0] ?? ''}`.toUpperCase()))
      .catch(() => {});
  }, [month, isCurrentMonth]);

  // Reload whenever this screen comes into focus (e.g. after saving an entry)
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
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
        <HomeHeader initials={initials} unread={unread} pending={pendingNotifications} onMenu={openSideMenu} />
        <Text style={styles.cloudStatus} accessibilityLiveRegion="polite">
          {cloudPending === 0 ? 'Saved to cloud' : `${cloudPending} pending`}
        </Text>
        <SyncStatusLabel />
        {loading ? (
          <Skeleton height={170} radius={24} style={{ marginTop: 16 }} />
        ) : (
          <Stagger index={0}>
            <BalanceCard
              balance={balance}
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
              <WeekSpendCard days={week.days} lastWeekTotal={week.lastWeekTotal} />
            </Stagger>
            {budget ? (
              <Stagger index={2}>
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
      <SearchResults scope="Transactions" active={setSearching}/>
      {!searching&&<>
      <AnimatedFlatList
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        style={styles.screen}
        contentContainerStyle={styles.content}
        data={loading ? [] : recent}
        keyExtractor={(t) => String(t.id)}
        ListHeaderComponent={
          <View>
            <RefreshStatus error={refreshError} />
            <Animated.View style={headerStyle}>{header}</Animated.View>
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
      </>}

      <Modal visible={monthPickerVisible} transparent animationType="fade" onRequestClose={() => setMonthPickerVisible(false)}>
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
      </Modal>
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
  cloudStatus: { fontSize: 12, color: colors.textPrimary, paddingHorizontal: 16, paddingBottom: 4 },
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: 120 },
  band: { paddingTop: 52, paddingHorizontal: 16, paddingBottom: 0 },
  body: { paddingHorizontal: 16, paddingTop: 12 },
  rowWrap: { paddingHorizontal: 16, backgroundColor: colors.cardBg, marginHorizontal: 16 },
  notifBanner: { backgroundColor: colors.trackBg, borderRadius: 14, padding: 12, marginTop: 8, borderWidth: 1, borderColor: colors.primaryLight },
  notifBannerText: { color: colors.primaryDark, fontWeight: '600', fontSize: 13 },
  links: { gap: 8, paddingVertical: 14 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: colors.cardBg },
  linkText: { fontSize: 13, fontWeight: '600', color: colors.textPrimary },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4, marginBottom: 4 },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: colors.textPrimary },
  seeAll: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: 4 },
  seeAllText: { fontSize: 13, fontWeight: '600', color: colors.primary },
  empty: { textAlign: 'center', color: colors.textSecondary, marginTop: 24 },
  modalBackdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', alignItems: 'center', padding: 24 },
  monthPickerCard: { backgroundColor: colors.cardBg, borderRadius: 16, width: '100%', maxHeight: '70%', paddingVertical: 8 },
  monthOption: { paddingHorizontal: 20, paddingVertical: 14, minHeight: 48 },
  monthOptionActive: { backgroundColor: colors.trackBg },
  monthOptionText: { fontSize: 15, color: colors.primary, fontWeight: '600' },
  monthOptionTextActive: { color: colors.textPrimary },
  monthHistoryLabel: { fontSize: 12, fontWeight: '700', color: colors.textSecondary, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 4 },
});
