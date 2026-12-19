import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { router, usePathname } from 'expo-router';
import Animated, {
  FadeInLeft,
  ReduceMotion,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { clearToken } from '../api/client';
import { dayRange, istDateKey, summarizeDay } from '../collectionStats';
import { getSyncMeta, listCollectionBetween, setSyncMeta } from '../db';
import { badgeText, isActiveItem, roleLabel, visibleMenuItems, type MenuItem } from '../menuItems';
import { clearWhoAmI, refreshWhoAmI, useWhoAmI } from '../useRole';
import { CoinMark } from '../ui/Logo';
import PressableScale from '../ui/PressableScale';
import { DURATION, haptic } from '../ui/motion';
import { useStyles, useTheme } from '../themeMode';
import type { Palette } from '../theme';

type Props = { visible: boolean; onClose: () => void };

const TAB_HREFS = ['/home', '/dashboard', '/profile'];

/** Leaves the stack as Home -> screen so the back button returns Home first, and never stacks the same screen twice. */
function openFromDrawer(href: string) {
  if (router.canDismiss()) router.dismissAll();
  if (TAB_HREFS.includes(href)) {
    router.navigate(href as '/home');
    return;
  }
  router.navigate('/home');
  router.push(href as '/settings');
}

/** Slide-in left drawer. Rendered once for the whole app by SideMenuHost. */
export default function SideMenu({ visible, onClose }: Props) {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reduce = useReducedMotion();
  const pathname = usePathname();
  const who = useWhoAmI();
  const panelWidth = Math.round(width * 0.8);
  const progress = useSharedValue(0);
  const [mounted, setMounted] = useState(visible);
  // Payments that arrived since Daily collection was last opened. Reset to zero when it is opened.
  const [todayCount, setTodayCount] = useState(0);
  const items = useMemo(() => visibleMenuItems(who.role), [who.role]);
  const version = Constants.expoConfig?.version ?? '1.0.0';

  const unmount = useCallback(() => setMounted(false), []);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      progress.value = withTiming(1, { duration: reduce ? 0 : DURATION.screen });
      refreshWhoAmI();
      void (async () => {
        let seenAt = Number(await getSyncMeta('collection_seen_at'));
        if (!Number.isFinite(seenAt) || seenAt <= 0) {
          // First run on this phone: nothing is new yet.
          seenAt = Date.now();
          await setSyncMeta('collection_seen_at', String(seenAt));
        }
        const rows = await listCollectionBetween(seenAt, Date.now() + 1);
        setTodayCount(summarizeDay(rows).count);
      })().catch(() => setTodayCount(0));
    } else if (mounted) {
      if (reduce) {
        progress.value = 0;
        setMounted(false);
      } else {
        progress.value = withTiming(0, { duration: DURATION.screen }, (finished) => {
          if (finished) runOnJS(unmount)();
        });
      }
    }
  }, [visible, reduce, progress, mounted, unmount]);

  // Swipe left on the panel to close it.
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_e, g) => g.dx < -12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderMove: (_e, g) => {
          progress.value = Math.max(0, Math.min(1, 1 + g.dx / panelWidth));
        },
        onPanResponderRelease: (_e, g) => {
          if (g.dx < -panelWidth * 0.3 || g.vx < -0.5) onClose();
          else progress.value = withTiming(1, { duration: reduce ? 0 : 150 });
        },
        onPanResponderTerminate: () => {
          progress.value = withTiming(1, { duration: reduce ? 0 : 150 });
        },
      }),
    [panelWidth, onClose, progress, reduce],
  );

  const overlayStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const panelStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: (progress.value - 1) * panelWidth }],
  }));

  const go = (item: MenuItem) => {
    haptic.light();
    onClose();
    if (isActiveItem(pathname, item.href)) return;
    openFromDrawer(item.href);
  };

  const logout = () => {
    Alert.alert('Log out', 'Do you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log out',
        style: 'destructive',
        onPress: async () => {
          await clearToken();
          clearWhoAmI();
          onClose();
          router.replace('/login');
        },
      },
    ]);
  };

  if (!mounted) return null;

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Animated.View style={[styles.overlay, overlayStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close menu" />
        </Animated.View>
        <Animated.View
          {...pan.panHandlers}
          style={[styles.panel, { width: panelWidth, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }, panelStyle]}
          accessibilityViewIsModal
        >
          <View style={styles.brand}>
            <CoinMark size={40} />
            <Text style={styles.brandName} accessibilityRole="header">Expense Tracker</Text>
          </View>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.list}>
            {items.map((item, index) => {
              const active = isActiveItem(pathname, item.href);
              const badge = item.key === 'daily-collection' ? badgeText(todayCount) : null;
              return (
                <Animated.View
                  key={item.key}
                  entering={FadeInLeft.duration(220).delay(index * 40).reduceMotion(ReduceMotion.System)}
                >
                  {item.separatorAbove ? <View style={styles.separator} /> : null}
                  <PressableScale
                    accessibilityRole="menuitem"
                    accessibilityLabel={badge ? `${item.label}, ${badge} new payments` : item.label}
                    accessibilityState={{ selected: active }}
                    onPress={() => go(item)}
                    style={[styles.item, active && styles.itemActive]}
                  >
                    {active ? <View style={styles.indicator} /> : null}
                    <Ionicons
                      name={item.icon as keyof typeof Ionicons.glyphMap}
                      size={24}
                      color={active ? colors.primary : colors.textSecondary}
                    />
                    <Text style={[styles.itemText, active && styles.itemTextActive]} numberOfLines={1}>
                      {item.label}
                    </Text>
                    {badge ? (
                      <View style={styles.badge}>
                        <Text style={styles.badgeText}>{badge}</Text>
                      </View>
                    ) : null}
                  </PressableScale>
                </Animated.View>
              );
            })}
          </ScrollView>
          <View style={styles.footer}>
            <Text style={styles.footerName} numberOfLines={1}>{who.name || 'Signed in'}</Text>
            <Text style={styles.footerRole}>{roleLabel(who.role)}</Text>
            <Text style={styles.footerVersion}>Version {version}</Text>
            <PressableScale accessibilityRole="button" accessibilityLabel="Log out" onPress={logout} style={styles.logout}>
              <Ionicons name="log-out-outline" size={20} color={colors.expense} />
              <Text style={styles.logoutText}>Log out</Text>
            </PressableScale>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  root: { flex: 1, flexDirection: 'row' },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.overlay },
  panel: { backgroundColor: colors.card, height: '100%' },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  brandName: { color: colors.textPrimary, fontSize: 18, fontWeight: '700', flex: 1 },
  list: { paddingHorizontal: 12, paddingVertical: 8 },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: 8, marginHorizontal: 4 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 16, height: 56, paddingHorizontal: 16, borderRadius: 14, overflow: 'hidden' },
  itemActive: { backgroundColor: colors.primaryPale },
  indicator: { position: 'absolute', left: 0, top: 14, bottom: 14, width: 4, borderRadius: 2, backgroundColor: colors.primary },
  itemText: { flex: 1, color: colors.textPrimary, fontSize: 16, fontWeight: '500' },
  itemTextActive: { color: colors.primaryDark, fontWeight: '700' },
  badge: { minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 7, backgroundColor: colors.primaryButton, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: colors.onPrimary, fontSize: 12, fontWeight: '800' },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    gap: 2,
  },
  footerName: { color: colors.textPrimary, fontSize: 15, fontWeight: '700' },
  footerRole: { color: colors.textSecondary, fontSize: 13 },
  footerVersion: { color: colors.textSecondary, fontSize: 12, marginBottom: 8 },
  logout: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.expense,
  },
  logoutText: { color: colors.expense, fontSize: 15, fontWeight: '700' },
});
