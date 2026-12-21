import {apiFetch} from '../api/client';
import {useEffect} from 'react';
import type {Hit} from '../search';
import SearchBar,{Highlight} from '../components/SearchBar';
import {matcher} from '../search';
import {useState as useQueryState} from 'react';
import { AI_NAME } from '../brand';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, SectionList, StyleSheet, Text, View } from 'react-native';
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
import {
  fetchNotifications,
  loadCachedNotifications,
  markAllNotificationsRead,
  markNotificationRead,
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

export default function NotificationsScreen() {
  const [query,setQuery]=useQueryState('');
  const matches=matcher(query);
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [offline, setOffline] = useState(false);

  const load = useCallback(async (f: NotificationFilter, isRefresh = false) => {
    if (!isRefresh) setLoading(true);
    try {
      const list = await fetchNotifications(f);
      setItems(list);
      setOffline(false);
    } catch {
      const cached = await loadCachedNotifications(f);
      setItems(cached ?? []);
      setOffline(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load(filter);
    }, [load, filter]),
  );

  const sections = useMemo(() => {
    const today = items.filter((n) => isToday(n.createdAt));
    const earlier = items.filter((n) => !isToday(n.createdAt));
    return [
      ...(today.length ? [{ title: 'Today', data: today }] : []),
      ...(earlier.length ? [{ title: 'Earlier', data: earlier }] : []),
    ];
  }, [items]);

  const markRead = useCallback(async (n: AppNotification) => {
    if (n.isRead) return;
    setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, isRead: true, readAt: new Date().toISOString() } : x)));
    markNotificationRead(n.id).catch(() => {});
  }, []);

  const markAll = async () => {
    haptic.light();
    setItems((prev) => prev.map((x) => ({ ...x, isRead: true })));
    markAllNotificationsRead().catch(() => {});
  };

  const [older,setOlder]=useState<Hit[]>([]);
  useEffect(()=>{
    let live=true;
    setOlder([]);
    if(query&&filter==='all')void apiFetch<Hit[]>('/api/search?scope=Notifications&q='+encodeURIComponent(query))
      .then(rows=>{if(live)setOlder(rows.filter(r=>!items.some(n=>n.id===r.id)));}).catch(()=>{});
    return ()=>{live=false;};
  },[query,items,filter]);
  const found=sections.map(g=>({...g,data:g.data.filter(x=>matches(x.title))})).filter(g=>g.data.length);
  return (
    <View style={styles.screen}>
      <OfflineBanner />
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <PressableScale accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </PressableScale>
        <Text style={styles.title} accessibilityRole="header">Notifications</Text>
        <PressableScale accessibilityRole="button" accessibilityLabel="Mark all read" onPress={markAll} style={styles.iconBtn}>
          <Ionicons name="checkmark-done" size={22} color={colors.primary} />
        </PressableScale>
      </View>

      <SearchBar onChange={setQuery} empty={!found.length&&!older.length}/>
      <View style={styles.chips}>
        {FILTERS.map((f) => {
          const active = f.key === filter;
          return (
            <Chip key={f.key} label={f.label} selected={active} onPress={() => { haptic.light(); setFilter(f.key); }} />
          );
        })}
      </View>

      {offline ? <Text style={styles.offlineNote}>Showing saved notifications (offline)</Text> : null}

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      ) : (
        <SectionList
          sections={found}
          keyExtractor={(n) => n.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(filter, true); }} />}
          ListEmptyComponent={query?undefined:<Text style={styles.empty}>No notifications yet.</Text>}
          ListFooterComponent={<View>{older.map(r=><Text key={r.id} style={styles.cardTitle}><Highlight text={r.title} query={query}/></Text>)}</View>}
          renderSectionHeader={({ section }) => <Text style={styles.sectionHeader}>{section.title.toUpperCase()}</Text>}
          renderItem={({ item, index }) => <Card query={query} n={item} index={index} onRead={markRead} />}
          stickySectionHeadersEnabled={false}
        />
      )}
    </View>
  );
}

function Card({ n, index, onRead,query }: {query:string; n: AppNotification; index: number; onRead: (n: AppNotification) => void }) {
  const styles = useStyles(makeStyles);
  const dark = n.type === 'AI_INSIGHT';
  const colors = useTheme();
  const types = makeTypeStyles(colors);
  const s = types[n.type] ?? types.ALERT;
  return (
    <Stagger index={Math.min(index, 8)}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`${n.title}. ${n.body}${n.isRead ? '' : '. Unread'}`}
        onPress={() => onRead(n)}
        style={[styles.card, dark && styles.cardDark]}
      >
        <View style={[styles.iconWrap, { backgroundColor: dark ? colors.card : s.bg }]}>
          <Ionicons name={s.icon as keyof typeof Ionicons.glyphMap} size={20} color={dark ? colors.primaryLight : s.fg} />
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.cardTop}>
            <Text style={[styles.cardTitle, dark && { color: colors.textPrimary }]} numberOfLines={1}>{dark ? `${AI_NAME} Insight` : <Highlight query={query} text={n.title}/>}</Text>
            <Text style={[styles.time, dark && { color: colors.textSecondary }]}>{timeLabel(n.createdAt)}</Text>
            {!n.isRead ? <View style={styles.dot} accessibilityLabel="Unread" /> : null}
          </View>
          <Text style={[styles.cardBody, dark && { color: colors.textSecondary }]}>{dark && n.title ? <Highlight text={n.title+'. '+n.body} query={query}/> : n.body}</Text>
          {dark ? (
            <View style={styles.actions}>
              <PressableScale onPress={() => { onRead(n); router.push('/ai-chat'); }} style={styles.showBtn} accessibilityRole="button">
                <Text style={styles.showText}>Show me</Text>
              </PressableScale>
              <PressableScale onPress={() => onRead(n)} style={styles.laterBtn} accessibilityRole="button">
                <Text style={styles.laterText}>Later</Text>
              </PressableScale>
            </View>
          ) : null}
        </View>
      </PressableScale>
    </Stagger>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.semiBold, fontSize: 18, color: colors.textPrimary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingVertical: 8 },
  offlineNote: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, paddingHorizontal: 16, paddingBottom: 4 },
  // Section titles: a caption-size heading with the group label kept in capitals.
  sectionHeader: { fontFamily: fonts.semiBold, fontSize: 12, letterSpacing: 1, color: colors.textSecondary, marginTop: 24, marginBottom: 8 },
  empty: { fontFamily: fonts.regular, textAlign: 'center', color: colors.textSecondary, marginTop: 48 },
  // One grouped card per notification: card surface, 20 px radius, hairline border.
  card: { flexDirection: 'row', gap: 16, backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, padding: 16, marginBottom: 8 },
  cardDark: { backgroundColor: colors.card, borderColor: colors.primaryStrongTint },
  iconWrap: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { flex: 1, fontFamily: fonts.semiBold, fontSize: 15, color: colors.textPrimary },
  time: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  cardBody: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 4, lineHeight: 18 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  showBtn: { minHeight: 44, paddingHorizontal: 16, borderRadius: 999, backgroundColor: colors.primaryButton, justifyContent: 'center' },
  showText: { fontFamily: fonts.semiBold, color: colors.onPrimary, fontSize: 13 },
  laterBtn: { minHeight: 44, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, justifyContent: 'center' },
  laterText: { fontFamily: fonts.medium, color: colors.textPrimary, fontSize: 13 },
});
