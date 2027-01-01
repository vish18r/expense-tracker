import { EmptyState } from '../ui/kit';
import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { space } from '../ui/designTokens';
import {DURATION as timings} from '../motion';
import {useAnimationsOn} from '../ui/useMotionOn';
import { withScreen, ScreenHeader, HeaderTitle } from '../ui/Screen';
import Overlay from '../ui/Overlay';
import {apiFetch} from '../api/client';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, FlatList, ScrollView, Pressable, Share, StyleSheet, View } from 'react-native';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import {IncomeSheet, defaults, type Channel} from '../components/IncomeSheet';
import {useRole} from '../useRole';
import {syncDailyCloudBestEffort} from '../dailyCloudSync';
import {sourceKey, breakdown, isSale} from '../collectionStats';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, { useAnimatedStyle,  useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { countDailyPending, markCollectionReversed, listCollectionBetween, setSyncMeta, shopSources } from '../db';
import { ledgerSyncNow, refreshLedgerCounts } from '../ledgerSync';
import { formatMoney } from '../format';
import {
  bestDay,
  dayCsv,
  dayLabel,
  dayRange,
  dayStartMs,
  findPossibleDuplicates,
  formatDateIST,
  formatTimeIST,
  hourlyTotals,
  receiptText,
  istDateKey,
  istMonthKey,
  monthRange,
  salesTotal,
  shiftDay,
  summarizeDay,
  type CollectionRow,
} from '../collectionStats';
import { notifyCollectionChanged, subscribeCollectionChanged } from '../collectionEvents';
import { printPaytmList } from '../printPaytmList';
import { useStyles, useTheme } from '../themeMode';
import { fonts, type Palette } from '../theme';
import HamburgerButton from '../components/HamburgerButton';
import PressableScale from '../ui/PressableScale';
import Button from '../components/Button';
import { haptic } from '../ui/motion';

const makeBadges = (colors: Palette): Record<string, { label: string; fg: string; bg: string }> => ({
  UPI_SALE: { label: 'UPI sale', fg: colors.primaryDark, bg: colors.primaryPale },
  CASH_SALE: { label: 'Cash sale', fg: colors.income, bg: colors.incomePale },
  SETTLEMENT: { label: 'Settlement', fg: colors.textSecondary, bg: colors.inputBackground },
  REFUND: { label: 'Refund', fg: colors.expense, bg: colors.expensePale },
  OTHER: { label: 'Other', fg: colors.textSecondary, bg: colors.inputBackground },
});

const Row = memo(function Row({
  item, channel,
  fresh,
  dup,
  onPress,
}: {
  item: CollectionRow; channel: Channel;
  fresh: boolean;
  dup: boolean;
  onPress: (r: CollectionRow) => void;
}) {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const reduce = !useAnimationsOn();
  const flash = useSharedValue(fresh && !reduce ? 1 : 0);
  useEffect(() => {
    if (fresh && !reduce) {
      flash.value = 1;
      flash.value = withTiming(0, { duration: timings.pulse });
    }
  }, [fresh, reduce, flash]);
  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.value }));
  const badges = makeBadges(colors);
  const badge = badges[item.eventType] ?? badges.OTHER;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${formatDateIST(item.occurredAt)}, ${formatTimeIST(item.occurredAt)}, ${item.payerName}, ${formatMoney(item.amount)}, ${badge.label}${dup ? ', possible duplicate' : ''}. Tap for options`}
      onPress={() => onPress(item)}
      style={styles.row}
    >
      <Animated.View pointerEvents="none" style={[styles.flash, flashStyle]} />
      <View style={styles.railIcon}><Text style={{color:channel.color,fontSize: typeScale.heading,fontWeight:fonts.bold}}>{channel.icon}</Text></View>
      <View style={styles.rowTimeBox}>
        <Text style={styles.rowTime}>{formatTimeIST(item.occurredAt)}</Text>
        <Text style={styles.rowDate}>{formatDateIST(item.occurredAt)}</Text>
      </View>
      {item.synced === 0 ? <View style={styles.waitDot} accessibilityLabel="Waiting to sync" /> : null}
      <View style={{ flex: 1 }}>
        <Text style={styles.rowName} numberOfLines={1}>{item.payerName || item.note || channel.name}</Text>
        <View style={styles.badgeLine}>
          <View style={[styles.badge, { backgroundColor: badge.bg }]}>
            <Text style={[styles.badgeText, { color: channel.color }]}>{isSale(item)?channel.name:badge.label}{sourceKey(item)==='PAYTM'?' · Auto':''}</Text>
          </View>
          {dup ? (
            <View style={[styles.badge, { backgroundColor: colors.expensePale }]}>
              <Text style={[styles.badgeText, { color: colors.expense }]}>Possible duplicate</Text>
            </View>
          ) : null}
        </View>
      </View>
      <Text style={styles.rowAmount}>{formatMoney(item.amount)}</Text>
    </Pressable>
  );
});

/** One figure card: label, value and a sub-line that is always rendered, so paired cards line up. */
function StatCard({label,value,sub}:{label:string;value:string;sub:string}) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.smallCard}>
      <Text style={styles.smallLabel} numberOfLines={1}>{label}</Text>
      <Text style={styles.smallValue} numberOfLines={1}>{value}</Text>
      <Text style={styles.smallSub} numberOfLines={1}>{sub}</Text>
    </View>
  );
}

function CloudLabel({pending}: {pending:number}) {
  const styles = useStyles(makeStyles);
  if (!pending) return null;
  return <PressableScale accessibilityRole="button" style={styles.ledgerLabel}
    onPress={()=>void syncDailyCloudBestEffort().then(()=>notifyCollectionChanged())}>
    <View style={[styles.ledgerDot,styles.ledgerDotWait]}/>
    <Text style={styles.ledgerText}>{pending} waiting for cloud backup · Retry</Text>
  </PressableScale>;
}

function DailyCollectionScreen() {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const todayKey = istDateKey(Date.now());
  const params=useLocalSearchParams<{day?:string;entry?:string}>();
  const [dayKey, setDayKey] = useState(params.day && /^\d{4}-\d{2}-\d{2}$/.test(params.day)?params.day:todayKey);
  const [rows, setRows] = useState<CollectionRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [fresh, setFresh] = useState<Set<number>>(new Set());
  const [addOpen, setAddOpen] = useState(false);
  const role=useRole();
  const [shared,setShared]=useState<number|null>(null);
  useFocusEffect(useCallback(()=>{
    let live=true;
    const refresh=()=>{
      if(role!=='STAFF'){setShared(null);return;}
      apiFetch<{paise:number}>('/api/daily-collection/shop-total')
        .then(r=>{if(live)setShared(r.paise);}).catch(()=>{if(live)setShared(null);});
    };
    refresh();
    const timer=setInterval(refresh,60000);
    return ()=>{live=false;clearInterval(timer);};
  },[role]));
  const [pending,setPending]=useState(0);
  const [channels,setChannels]=useState<Channel[]>(defaults);
  const [filter,setFilter]=useState('');
  useEffect(()=>setFilter(''),[dayKey]);
  const channel=(key:string)=>channels.find(x=>x.clientId===key)??defaults[7];
  const seen = useRef<Set<number> | null>(null);
  const dayKeyRef = useRef(dayKey);
  dayKeyRef.current = dayKey;
  // Tapping a row opens its options; Edit opens the edit form for the same row.
  const [picked, setPicked] = useState<CollectionRow | null>(null);
  const opened=useRef('');
  useEffect(()=>{
    const row=rows.find(r=>String(r.id)===params.entry);
    if(row&&params.entry&&opened.current!==params.entry){setPicked(row);opened.current=params.entry;}
  },[rows,params.entry]);
  const [editing, setEditing] = useState<CollectionRow | null>(null);
  const load = useCallback(async () => {
    const key = dayKeyRef.current;
    setPending(await countDailyPending());
    setChannels([...defaults,...await shopSources()]);
    const month = monthRange(istMonthKey(dayRange(key).start));
    const yesterday = dayRange(shiftDay(key, -1));
    const yearStart = dayStartMs(`${key.slice(0, 4)}-01-01`);
    const from = Math.min(month.start, yesterday.start, yearStart);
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
      // Opening this screen marks everything so far as seen; the side-menu badge goes back to zero.
      void setSyncMeta('collection_seen_at', String(Date.now())).catch(() => {});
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
    const yearStart = dayStartMs(`${dayKey.slice(0, 4)}-01-01`);
    const yearRows = rows.filter((r) => r.occurredAt >= yearStart && r.occurredAt < mRange.end);
    return {
      dayRows,
      today,
      yesterdayTotal,
      yearTotal: salesTotal(yearRows),
      monthTotal: salesTotal(monthRows),
      monthCount: monthRows.length,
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

  const groups=breakdown(stats.dayRows);
  const cash=(groups.get('CASH')?.paise??0)/100;
  const saved=(day:string)=>{
    haptic.success();
    setDayKey(day);
    notifyCollectionChanged();
    void ledgerSyncNow().finally(()=>syncDailyCloudBestEffort().then(()=>notifyCollectionChanged()));
  };
  const duplicateIds = useMemo(() => findPossibleDuplicates(stats.dayRows.filter(r=>sourceKey(r)==="PAYTM")), [stats.dayRows]);

  const shareReceipt = async (r: CollectionRow) => {
    setPicked(null);
    try {
      await Share.share({ title: 'Payment receipt', message: receiptText(r, formatMoney, channel(sourceKey(r)).name) });
    } catch {
      Alert.alert('Could not share', 'Try again.');
    }
  };

  const startEdit=(r:CollectionRow)=>{
    setPicked(null);
    setEditing(r);
    setAddOpen(true);
  };

  const runDelete = async (r: CollectionRow) => {
    try {
      await markCollectionReversed(r.id);
      void syncDailyCloudBestEffort();
      notifyCollectionChanged();
      await load();
    } catch (e) {
      Alert.alert('Could not delete it', 'Try again.');
    }
  };

  const confirmDelete = (r: CollectionRow) => {
    setPicked(null);
    Alert.alert(
      'Delete this payment?',
      `${r.payerName}, ${formatMoney(r.amount)}, ${formatDateIST(r.occurredAt)} ${formatTimeIST(r.occurredAt)}.\n\nIt will be taken out of the totals.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => void runDelete(r) },
      ],
    );
  };

  const printDay = async () => {
    try {
      await printPaytmList(dayKey, stats.dayRows);
    } catch {
      Alert.alert('Could not print', 'Try again.');
    }
  };

  const exportCsv = async () => {
    try {
      await Share.share({ title: `Collection ${dayKey}`, message: dayCsv(dayKey, stats.dayRows) });
    } catch {
      Alert.alert('Could not share', 'Try again.');
    }
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <HamburgerButton />
        <HeaderTitle>Daily collection</HeaderTitle>
        <PressableScale accessibilityRole="button" accessibilityLabel="Export day to CSV" onPress={exportCsv} style={styles.navBtn}>
          <Ionicons name="share-outline" size={22} color={colors.textPrimary} />
        </PressableScale>
      </ScreenHeader>

      <FlatList
        data={filter?stats.dayRows.filter(r=>sourceKey(r)===filter):stats.dayRows}
        keyExtractor={(r) => String(r.id)}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 110, gap: 10 }}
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

            {role==='STAFF'&&shared!=null&&isToday&&<Text style={styles.sectionTitle}>Shop today · {formatMoney(shared/100)}</Text>}
            <View style={styles.hero}>
              <Text style={styles.heroLabel}>{isToday ? "Today's collection" : 'Collection'}</Text>
              <Text style={styles.heroAmount} accessibilityLabel={`Collection ${formatMoney(stats.today.total)}`}>{formatMoney(stats.today.total)}</Text>
              <View style={styles.heroRow}>
                <View style={styles.heroStat}>
                  <Text style={styles.heroStatValue}>{stats.today.count}</Text>
                  <Text style={styles.heroStatLabel}>Payments</Text>
                </View>
              </View>
              <Text style={styles.compare}>{compare}</Text>
            </View>

            <Button label="Add income" onPress={()=>{setEditing(null);setAddOpen(true);}}/>
            <View style={styles.chartCard}>
              <Text style={styles.sectionTitle}>By source · Avg {formatMoney(stats.today.average)}</Text>
              <Text style={styles.smallLabel}>Cash {formatMoney(cash)}   •   Online {formatMoney(stats.today.total-cash)}</Text>
              <ScrollView horizontal contentContainerStyle={{gap:space.xs,paddingVertical:space.xs}}>
                {[...groups].map(([key,g])=>{
                  const x=channel(key);
                  return <Pressable key={key} accessibilityRole="button" accessibilityState={{selected:key===filter}}
                    onPress={()=>setFilter(filter===key?'':key)}
                    style={[styles.sourceChip,key===filter&&styles.sourceChipOn,{borderColor:key===filter?x.color:colors.cardBorder}]}>
                    <Text style={styles.sourceChipName}>{x.icon} {x.name} · {g.count}</Text>
                    <Text style={styles.sourceChipAmount}>{formatMoney(g.paise/100)}</Text>
                    <View style={{height:4,borderRadius:2,backgroundColor:colors.primaryPale,overflow:'hidden'}}>
                      <View style={{height:4,backgroundColor:x.color,width:`${g.paise/stats.today.total}%`}}/>
                    </View>
                  </Pressable>;
                })}
              </ScrollView>
              {!!filter&&<Pressable onPress={()=>setFilter('')}><Text style={styles.printText}>Show all sources</Text></Pressable>}
            </View>
            <View style={styles.twoCol}>
              <StatCard label={isToday ? 'Today' : 'This day'} value={formatMoney(stats.today.total)} sub={`${stats.today.count} payments`}/>
              <StatCard label="This month" value={formatMoney(stats.monthTotal)} sub={`${stats.monthCount} entries`}/>
            </View>
            <View style={styles.twoCol}>
              <StatCard label="Best day" value={stats.best ? formatMoney(stats.best.total) : '-'} sub={stats.best ? dayLabel(stats.best.key) : 'No sales yet'}/>
              <StatCard label="This year" value={formatMoney(stats.yearTotal)} sub={dayKey.slice(0, 4)}/>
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

            {role==='SUPER_ADMIN'&&<Button label="Admin · Daily collection" variant="outline" onPress={()=>router.push('/admin-daily')}/>}
            <CloudLabel pending={pending} />


            <View style={styles.sectionRow}>
              <Text style={[styles.sectionTitle, { flex: 1 }]}>Payments</Text>
              <PressableScale accessibilityRole="link" accessibilityLabel="See all payments" onPress={() => router.push('/daily-collection-all')} style={styles.printBtn}>
                <Text style={styles.printText}>See all</Text>
              </PressableScale>
              <PressableScale accessibilityRole="button" accessibilityLabel="Print Paytm for Business payments for this day" onPress={() => void printDay()} style={styles.printBtn}>
                <Ionicons name="print-outline" size={18} color={colors.primaryDark} />
                <Text style={styles.printText}>Print Paytm list</Text>
              </PressableScale>
            </View>
          </View>
        }
        renderItem={({ item }) => (
          <Swipeable renderRightActions={()=><View style={{flexDirection:'row',alignItems:'center',gap:space.sm,padding:12}}>
            {sourceKey(item)!=='PAYTM'&&<Pressable onPress={()=>startEdit(item)}><Text style={styles.printText}>Edit</Text></Pressable>}
            <Pressable onPress={()=>confirmDelete(item)}><Text style={{color:colors.expense}}>Delete</Text></Pressable>
          </View>}>
          <Row channel={channel(sourceKey(item))} item={item} fresh={fresh.has(item.id)} dup={duplicateIds.has(item.id)} onPress={setPicked} /></Swipeable>
        )}
        ListEmptyComponent={
          loaded ? <EmptyState icon="wallet-outline" title="No payments on this day yet." body="Paytm for Business payments appear here by themselves." /> : undefined
        }
      />

      {addOpen&&<IncomeSheet channels={channels} editing={editing} day={dayKey} owner={!!role&&role!=='STAFF'}
        last={rows.find(r=>isSale(r)&&sourceKey(r)!=='PAYTM')} saved={saved} close={()=>setAddOpen(false)}/>}

      <Overlay visible={picked !== null} transparent animationType="fade" onRequestClose={() => setPicked(null)}>
        <Pressable style={styles.backdrop} onPress={() => setPicked(null)} accessibilityLabel="Close options">
          <Pressable style={styles.modal} onPress={() => undefined}>
            {picked ? (
              <>
                <Text style={styles.modalTitle}>{picked.payerName || picked.note || channel(sourceKey(picked)).name}</Text>
                <Text style={styles.sheetSub}>
                  {formatMoney(picked.amount)} · {formatDateIST(picked.occurredAt)} {formatTimeIST(picked.occurredAt)}
                </Text>
                {duplicateIds.has(picked.id) ? (
                  <Text style={styles.sheetWarn}>
                    Another payment with the same name and amount was taken within 2 minutes. Check whether one is a double entry.
                  </Text>
                ) : null}
                {sourceKey(picked)!=='PAYTM'&&<PressableScale accessibilityRole="button" onPress={() => startEdit(picked)} style={styles.sheetBtn}>
                  <Ionicons name="create-outline" size={20} color={colors.textPrimary} />
                  <Text style={styles.sheetBtnText}>Edit income</Text>
                </PressableScale>}
                <PressableScale accessibilityRole="button" onPress={() => void shareReceipt(picked)} style={styles.sheetBtn}>
                  <Ionicons name="print-outline" size={20} color={colors.textPrimary} />
                  <Text style={styles.sheetBtnText}>Print or share receipt</Text>
                </PressableScale>
                <PressableScale accessibilityRole="button" onPress={() => confirmDelete(picked)} style={styles.sheetBtn}>
                  <Ionicons name="trash-outline" size={20} color={colors.expense} />
                  <Text style={[styles.sheetBtnText, { color: colors.expense }]}>Delete</Text>
                </PressableScale>
              </>
            ) : null}
            <PressableScale accessibilityRole="button" onPress={() => setPicked(null)} style={styles.cancel}>
              <Text style={styles.cancelText}>Close</Text>
            </PressableScale>
          </Pressable>
        </Pressable>
      </Overlay>

    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: space.xs },
  title: { fontWeight: fonts.semiBold, fontSize: typeScale.heading, color: colors.textPrimary },
  navBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: 'center', justifyContent: 'center' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginTop: space.xs },
  dateLabel: { flex: 1, textAlign: 'center', fontWeight: fonts.semiBold, fontSize: typeScale.body, color: colors.textPrimary },
  todayChip: { minHeight: 44, paddingHorizontal: 20, borderRadius: 999, backgroundColor: colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  todayChipText: { fontWeight: fonts.semiBold, color: colors.primaryPressed, fontSize: typeScale.caption },
  // Ink hero: the day's total on the dark ink surface, with the text tokens for ink.
  hero: { backgroundColor: colors.ink, borderRadius: 20, padding: 20, gap: space.xxs },
  heroLabel: { fontWeight: fonts.regular, color: colors.onInkMuted, fontSize: typeScale.caption },
  heroAmount: { fontWeight: fonts.bold, color: colors.onInk, fontSize: typeScale.display, lineHeight: 42, fontVariant: ['tabular-nums'] },
  heroRow: { flexDirection: 'row', gap: space.md, marginTop: space.sm },
  heroStat: {},
  heroStatValue: { fontWeight: fonts.semiBold, color: colors.onInk, fontSize: typeScale.heading, fontVariant: ['tabular-nums'] },
  heroStatLabel: { fontWeight: fonts.regular, color: colors.onInkMuted, fontSize: typeScale.caption },
  compare: { fontWeight: fonts.regular, color: colors.onInkMuted, fontSize: typeScale.caption, marginTop: space.sm },
  twoCol: { flexDirection: 'row', gap: 12 },
  smallCard: { flex: 1, backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, padding: 20 },
  smallLabel: { fontWeight: fonts.regular, color: colors.textSecondary, fontSize: typeScale.caption },
  smallValue: { fontWeight: fonts.semiBold, color: colors.textPrimary, fontSize: typeScale.heading, marginTop: space.xxs, textAlign: 'left', fontVariant: ['tabular-nums'] },
  smallSub: { fontWeight: fonts.regular, color: colors.textSecondary, fontSize: typeScale.small, marginTop: 2 },
  chartCard: { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, padding: 20, gap: 12 },
  sectionTitle: { fontWeight: fonts.semiBold, fontSize: typeScale.heading, color: colors.textPrimary },
  // Source chips: a tile per source, the selected one outlined in its own colour.
  sourceChip: { minWidth: 136, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.background, gap: 6 },
  sourceChipOn: { borderWidth: 2 },
  sourceChipName: { fontWeight: fonts.medium, color: colors.textPrimary, fontSize: typeScale.caption },
  sourceChipAmount: { fontWeight: fonts.semiBold, color: colors.textPrimary, fontSize: typeScale.body, fontVariant: ['tabular-nums'] },
  bars: { flexDirection: 'row', alignItems: 'flex-end', height: 74, marginTop: 12, gap: 2 },
  barCol: { flex: 1, justifyContent: 'flex-end' },
  bar: { backgroundColor: colors.primary, borderRadius: 2 },
  half: { flex: 1, width: undefined },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.xxs },
  axisText: { fontWeight: fonts.regular, fontSize: typeScale.small, color: colors.textSecondary },
  // Timeline entry: a channel-tinted rail on the left, then the time, name and amount.
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 20, paddingVertical: 12, backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, overflow: 'hidden' },
  flash: { ...StyleSheet.absoluteFill, backgroundColor: colors.primaryPale },
  railIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  rowTimeBox: { width: 76 },
  rowTime: { fontWeight: fonts.medium, fontSize: typeScale.caption, color: colors.textPrimary },
  rowDate: { fontWeight: fonts.regular, fontSize: typeScale.small, color: colors.textSecondary, marginTop: 2 },
  rowName: { fontWeight: fonts.semiBold, fontSize: typeScale.body, color: colors.textPrimary },
  badge: { alignSelf: 'flex-start', paddingHorizontal: space.xs, paddingVertical: 2, borderRadius: 999, marginTop: space.xxs },
  badgeText: { fontWeight: fonts.semiBold, fontSize: typeScale.small },
  rowAmount: { fontWeight: fonts.bold, fontSize: typeScale.body, color: colors.income, fontVariant: ['tabular-nums'] },
  empty: { fontWeight: fonts.regular, textAlign: 'center', color: colors.textSecondary, marginTop: space.md, paddingHorizontal: 20 },
  backdrop: { flex: 1, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', padding: space.md },
  modal: { width: '100%', backgroundColor: colors.card, borderRadius: 20, padding: space.md, gap: 12 },
  modalTitle: { fontWeight: fonts.semiBold, fontSize: typeScale.heading, color: colors.textPrimary },
  input: { minHeight: 48, borderRadius: 16, backgroundColor: colors.inputBackground, paddingHorizontal: 20, color: colors.textPrimary, fontWeight: fonts.regular, fontSize: typeScale.body },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: space.xs, marginTop: space.xs },
  cancel: { minHeight: 44, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  cancelText: { fontWeight: fonts.medium, color: colors.textSecondary },
  waitDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.warning, marginRight: space.xxs },
  ledgerLabel: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.xs, alignSelf: 'flex-start' },
  ledgerDot: { width: 8, height: 8, borderRadius: 4 },
  ledgerDotWait: { backgroundColor: colors.warning },
  ledgerDotOk: { backgroundColor: colors.incomeFill },
  ledgerText: { fontWeight: fonts.regular, color: colors.textSecondary, fontSize: typeScale.caption },
  badgeLine: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  sheetSub: { fontWeight: fonts.regular, color: colors.textSecondary, fontSize: typeScale.caption },
  sheetWarn: { fontWeight: fonts.medium, color: colors.expense, fontSize: typeScale.caption },
  sheetBtn: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: space.xxs },
  sheetBtnText: { fontWeight: fonts.medium, color: colors.textPrimary, fontSize: typeScale.body },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginTop: space.xs },
  printBtn: { minHeight: 44, paddingHorizontal: 20, borderRadius: 999, backgroundColor: colors.primaryPale, flexDirection: 'row', alignItems: 'center', gap: 6 },
  printText: { fontWeight: fonts.semiBold, color: colors.primaryPressed, fontSize: typeScale.caption },
});

export default withScreen(DailyCollectionScreen, { keyboard:true });
