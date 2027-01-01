import { EmptyState } from '../ui/kit';
import {actionSurface} from '../theme';
import {scale as typeScale} from '../typography';
import { space } from '../ui/designTokens';
import { AppText as Text } from '../ui/AppText';
import { withScreen, ScreenHeader, HeaderTitle } from '../ui/Screen';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import {grouped} from '../noticeModel';
import { AI_NAME } from '../brand';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import Chip from '../ui/Chip';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStyles, useTheme } from '../themeMode';
import { fonts, type Palette } from '../theme';
import PressableScale from '../ui/PressableScale';
import Stagger from '../ui/Stagger';
import { haptic } from '../ui/motion';
import OfflineBanner from '../components/OfflineBanner';
import { applyAppUpdate, getAppUpdateStatus } from '../appUpdate';
import {
  fetchNotifications,
  useInbox, matchesFilter, changeNotices, openNotice,
  type AppNotification,
  type NotificationFilter,
} from '../api/notifications';

const FILTERS: { key: NotificationFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'alerts', label: 'Alerts' },
  { key: 'ai', label: 'AI insights' },
  { key: 'payments', label: 'Payments' },
];

const makeTypeStyles = (colors: Palette) => ({
  ALERT: { icon: 'warning-outline', fg: colors.primary, bg: colors.tint },
  PAYMENT: { icon: 'wallet-outline', fg: colors.primary, bg: colors.tint },
  BILL: { icon: 'flash-outline', fg: colors.primary, bg: colors.tint },
  AI_INSIGHT: { icon: 'sparkles-outline', fg: colors.primary, bg: colors.tint },
} as const);

function timeLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const mins = Math.floor((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  if (mins < 24 * 60) return `${Math.floor(mins / 60)}h`;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();

function NotificationsScreen() {

  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const {rows,pending}=useInbox();
  const items=useMemo(()=>grouped(rows.filter(n=>matchesFilter(n,filter))),[rows,filter]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [offline, setOffline] = useState(false);

  const load = useCallback(async () => {
    try {await fetchNotifications();setOffline(false)}
    catch {setOffline(true)}
    finally {setLoading(false);setRefreshing(false)}
  }, []);
  const [updateReady, setUpdateReady] = useState(false);
  useFocusEffect(useCallback(()=>{
    void load();
    void getAppUpdateStatus().then(s => setUpdateReady(s === 'available')).catch(() => setUpdateReady(false));
  },[load]));

  const sections = useMemo(() => {
    const today = items.filter((n) => isToday(n.createdAt));
    const earlier = items.filter((n) => !isToday(n.createdAt));
    return [
      ...(today.length ? [{ title: 'Today', data: today }] : []),
      ...(earlier.length ? [{ title: 'Earlier', data: earlier }] : []),
    ];
  }, [items]);

  const markAll=()=>{haptic.light();changeNotices('all')};

  return (
    <View style={styles.screen}>
      <OfflineBanner />
      <ScreenHeader style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <PressableScale accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </PressableScale>
        <HeaderTitle>Notifications</HeaderTitle>
        <PressableScale accessibilityRole="button" accessibilityLabel="Mark all read" onPress={markAll} style={styles.iconBtn}>
          <Ionicons name="checkmark-done" size={22} color={colors.primary} />
        </PressableScale>
      </ScreenHeader>

      <View style={styles.chips}>
        {FILTERS.map((f) => {
          const active = f.key === filter;
          return (
            <Chip key={f.key} label={f.label} selected={active} onPress={() => { haptic.light(); setFilter(f.key); }} />
          );
        })}
      </View>

      {offline || pending.length ? <Text style={styles.offlineNote}>{pending.length?'Changes waiting to sync':'Showing saved notifications (offline)'}</Text> : null}

      {loading ? (
        <ActivityIndicator style={{ marginTop: space.xl }} color={colors.primary} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(n) => n.id}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 24 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
          ListHeaderComponent={updateReady ? (
            <View style={{ backgroundColor: colors.card, borderColor: colors.primary, borderWidth: 1, borderRadius: 12, padding: space.sm, marginTop: space.xs, marginBottom: space.sm, gap: space.xxs }}>
              <Text style={{ color: colors.textPrimary, fontSize: typeScale.body, fontWeight: '700' }}>MoneyLife update ready</Text>
              <Text style={{ color: colors.textSecondary, fontSize: typeScale.caption }}>Update now to get the latest features and fixes.</Text>
              <PressableScale accessibilityRole="button" accessibilityLabel="Update now" onPress={() => void applyAppUpdate().catch(() => {})} style={{ backgroundColor: colors.primary, borderRadius: 10, paddingVertical: space.xs, alignItems: 'center', marginTop: space.xxs }}>
                <Text style={{ color: colors.onButton, fontSize: typeScale.body, fontWeight: '700' }}>Update now</Text>
              </PressableScale>
            </View>
          ) : undefined}
          ListEmptyComponent={<EmptyState icon="notifications-outline" title="No notifications yet." />}
          renderSectionHeader={({ section }) => <Text style={styles.sectionHeader}>{section.title.toUpperCase()}</Text>}
          renderItem={({ item, index }) => <Card n={item} index={index} />}
          stickySectionHeadersEnabled={false}
        />
      )}
    </View>
  );
}

function Card({n,index}:{n:AppNotification;index:number}) {
  const styles = useStyles(makeStyles);
  const dark = n.type === 'AI_INSIGHT';
  const colors = useTheme();
  const types = makeTypeStyles(colors);
  const s = types[n.type as keyof typeof types] ?? types.ALERT;
  return (
    <Stagger index={Math.min(index, 8)}>
      <ReanimatedSwipeable onSwipeableOpen={()=>changeNotices('dismiss',[n])} overshootRight={false} renderRightActions={()=>(
        <PressableScale accessibilityRole="button" accessibilityLabel="Dismiss notification"
          style={{backgroundColor:colors.expense,padding:space.sm,justifyContent:'center',borderRadius:16,marginBottom:space.xs}}
          onPress={()=>changeNotices('dismiss',[n])}><Text style={{color:colors.onExpense}}>Dismiss</Text></PressableScale>
      )}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`${n.title}. ${n.body}${n.isRead ? '' : '. Unread'}`}
        onPress={() => void openNotice(n)}
        style={[styles.card, dark && styles.cardDark]}
      >
        <View style={[styles.iconWrap, { backgroundColor: dark ? colors.card : s.bg }]}>
          <Ionicons name={s.icon as keyof typeof Ionicons.glyphMap} size={20} color={dark ? colors.primaryLight : s.fg} />
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.cardTop}>
            <Text style={[styles.cardTitle, n.isRead && { fontWeight: fonts.regular }]} numberOfLines={1}>{dark ? `${AI_NAME} · ${n.ids?.length??1}` : n.title}</Text>
            <Text style={[styles.time, dark && { color: colors.textSecondary }]}>{timeLabel(n.createdAt)}</Text>
            {!n.isRead ? <View style={styles.dot} accessibilityLabel="Unread" /> : null}
          </View>
          <Text style={[styles.cardBody, dark && { color: colors.textSecondary }]}>{n.body}</Text>
        </View>
      </PressableScale>
      </ReanimatedSwipeable>
    </Stagger>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: space.xs },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: 'center', justifyContent: 'center' },
  title: { fontWeight: fonts.semiBold, fontSize: typeScale.heading, color: colors.textPrimary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, paddingHorizontal: 20, paddingVertical: space.xs },
  offlineNote: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary, paddingHorizontal: 20, paddingBottom: space.xxs },
  // Section titles: a caption-size heading with the group label kept in capitals.
  sectionHeader: { fontWeight: fonts.semiBold, fontSize: typeScale.caption, letterSpacing: 1, color: colors.textSecondary, marginTop: space.md, marginBottom: space.xs },
  empty: { fontWeight: fonts.regular, textAlign: 'center', color: colors.textSecondary, marginTop: space.xxl },
  // One grouped card per notification: card surface, 20 px radius, hairline border.
  card: { flexDirection: 'row', gap: space.sm, backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, padding: space.sm, marginBottom: space.xs },
  cardDark: { backgroundColor: colors.card, borderColor: colors.primaryStrongTint },
  iconWrap: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  cardTitle: { flex: 1, fontWeight: fonts.semiBold, fontSize: typeScale.body, color: colors.textPrimary },
  time: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  cardBody: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary, marginTop: space.xxs, lineHeight: 18 },
  actions: { flexDirection: 'row', gap: space.xs, marginTop: 12 },
  showBtn: { minHeight: 44, paddingHorizontal: 20, borderRadius: 999, ...actionSurface(colors), justifyContent: 'center' },
  showText: { fontWeight: fonts.semiBold, color: colors.blackTheme ? colors.textPrimary : colors.onPrimary, fontSize: typeScale.caption },
  laterBtn: { minHeight: 44, paddingHorizontal: 20, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, justifyContent: 'center' },
  laterText: { fontWeight: fonts.medium, color: colors.textPrimary, fontSize: typeScale.caption },
});

export default withScreen(NotificationsScreen);
