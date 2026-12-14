import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, SectionList, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import PressableScale from '../ui/PressableScale';
import Stagger from '../ui/Stagger';
import { haptic } from '../ui/motion';
import OfflineBanner from '../components/OfflineBanner';
import HeaderGradient from '../ui/HeaderGradient';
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

const STYLE_BY_TYPE = {
  ALERT: { icon: 'warning-outline', fg: colors.primary, bg: colors.tint },
  PAYMENT: { icon: 'wallet-outline', fg: colors.primary, bg: colors.tint },
  BILL: { icon: 'flash-outline', fg: colors.primary, bg: colors.tint },
  AI_INSIGHT: { icon: 'sparkles-outline', fg: colors.primary, bg: colors.tint },
} as const;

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

  return (
    <View style={styles.screen}>
      <HeaderGradient />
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

      <View style={styles.chips}>
        {FILTERS.map((f) => {
          const active = f.key === filter;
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

      {offline ? <Text style={styles.offlineNote}>Showing saved notifications (offline)</Text> : null}

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(n) => n.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(filter, true); }} />}
          ListEmptyComponent={<Text style={styles.empty}>No notifications yet.</Text>}
          renderSectionHeader={({ section }) => <Text style={styles.sectionHeader}>{section.title.toUpperCase()}</Text>}
          renderItem={({ item, index }) => <Card n={item} index={index} onRead={markRead} />}
          stickySectionHeadersEnabled={false}
        />
      )}
    </View>
  );
}

function Card({ n, index, onRead }: { n: AppNotification; index: number; onRead: (n: AppNotification) => void }) {
  const dark = n.type === 'AI_INSIGHT';
  const s = STYLE_BY_TYPE[n.type] ?? STYLE_BY_TYPE.ALERT;
  return (
    <Stagger index={Math.min(index, 8)}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`${n.title}. ${n.body}${n.isRead ? '' : '. Unread'}`}
        onPress={() => onRead(n)}
        style={[styles.card, dark && styles.cardDark]}
      >
        <View style={[styles.iconWrap, { backgroundColor: dark ? colors.inkSoft : s.bg }]}>
          <Ionicons name={s.icon as keyof typeof Ionicons.glyphMap} size={20} color={dark ? colors.primaryLight : s.fg} />
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.cardTop}>
            <Text style={[styles.cardTitle, dark && { color: colors.white }]} numberOfLines={1}>{dark ? 'Expense Tracker AI Insight' : n.title}</Text>
            <Text style={[styles.time, dark && { color: colors.textOnDarkMuted }]}>{timeLabel(n.createdAt)}</Text>
            {!n.isRead ? <View style={styles.dot} accessibilityLabel="Unread" /> : null}
          </View>
          <Text style={[styles.cardBody, dark && { color: colors.textOnDarkMuted }]}>{dark && n.title ? `${n.title}. ${n.body}` : n.body}</Text>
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

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.screenBg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingBottom: 8 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 18, fontWeight: '700', color: colors.textPrimary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingVertical: 8 },
  chip: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, justifyContent: 'center' },
  chipActive: { backgroundColor: colors.primaryPale, borderColor: colors.primaryPale },
  chipText: { fontSize: 13, fontWeight: '600', color: colors.textPrimary },
  chipTextActive: { color: colors.primaryDark },
  offlineNote: { fontSize: 12, color: colors.textSecondary, paddingHorizontal: 16, paddingBottom: 4 },
  sectionHeader: { fontSize: 11, fontWeight: '700', letterSpacing: 1, color: colors.textSecondary, marginTop: 12, marginBottom: 8 },
  empty: { textAlign: 'center', color: colors.textSecondary, marginTop: 48 },
  card: { flexDirection: 'row', gap: 12, backgroundColor: colors.white, borderRadius: 18, padding: 14, marginBottom: 10 },
  cardDark: { backgroundColor: colors.ink },
  iconWrap: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardTitle: { flex: 1, fontSize: 14, fontWeight: '700', color: colors.textPrimary },
  time: { fontSize: 11, color: colors.textSecondary },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  cardBody: { fontSize: 13, color: colors.textSecondary, marginTop: 4, lineHeight: 18 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  showBtn: { minHeight: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: colors.primary, justifyContent: 'center' },
  showText: { color: colors.white, fontWeight: '700', fontSize: 13 },
  laterBtn: { minHeight: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: colors.inkSoft, justifyContent: 'center' },
  laterText: { color: colors.white, fontWeight: '600', fontSize: 13 },
});
