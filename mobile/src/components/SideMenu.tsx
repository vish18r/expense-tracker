import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { space } from '../ui/designTokens';
import {useAnimationsOn} from '../ui/useMotionOn';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, PanResponder, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { router, usePathname } from 'expo-router';
import Animated, {
  FadeInLeft,
  ReduceMotion,
  runOnJS,
  useAnimatedStyle,

  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { confirmLogout } from './confirmLogout';
import { summarizeDay } from '../collectionStats';
import { getSyncMeta, listCollectionBetween, setSyncMeta } from '../db';
import { drawerActions, canOpenRoute, badgeText, isActiveItem, roleLabel, visibleMenuItems, type MenuItem } from '../menuItems';
import { refreshWhoAmI, useWhoAmI } from '../useRole';
import { CoinMark } from '../ui/Logo';
import PressableScale from '../ui/PressableScale';
import { DURATION, haptic } from '../ui/motion';
import { useStyles, useTheme } from '../themeMode';
import { fonts, type Palette } from '../theme';
import { APP_NAME } from '../brand';

type Props = { visible: boolean; onClose: () => void };

const TAB_HREFS = ['/home', '/dashboard', '/profile'];

/** Leaves the stack as Home -> screen so the back button returns Home first, and never stacks the same screen twice. */
function openFromDrawer(href: string) {
  if (['/khata','/shop-dashboard','/shop-profile'].includes(href)) {
    router.navigate(href as '/khata');
    return;
  }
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
  const reduce = !useAnimationsOn();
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
          else progress.value = withTiming(1, { duration: reduce ? 0 : DURATION.quick });
        },
        onPanResponderTerminate: () => {
          progress.value = withTiming(1, { duration: reduce ? 0 : DURATION.quick });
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

  const logout = () => confirmLogout(onClose);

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
          <View style={styles.header}>
            <View style={styles.brand}>
              <CoinMark size={36} />
              <Text style={styles.brandName} accessibilityRole="header">{APP_NAME}</Text>
            </View>
            <Text style={styles.userName} numberOfLines={1}>{who.name || 'Signed in'}</Text>
            <View style={styles.rolePill}>
              <Text style={styles.roleText}>{roleLabel(who.role)}</Text>
            </View>
          </View>

          {drawerActions.filter((action) => canOpenRoute(who.role, action.href)).length > 0 ? (
            <View style={styles.quickRow}>
              {drawerActions.filter((action) => canOpenRoute(who.role, action.href)).map((action) => (
                <PressableScale
                  key={action.key}
                  onPress={() => go(action)}
                  accessibilityRole="button"
                  style={styles.quickBtn}
                >
                  <Ionicons name={action.icon as keyof typeof Ionicons.glyphMap} size={20} color={colors.primary} />
                  <Text style={styles.quickText}>{action.label}</Text>
                </PressableScale>
              ))}
            </View>
          ) : null}

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.list}>
            {items.map((item, index) => {
              const active = isActiveItem(pathname, item.href);
              const badge = item.key === 'daily-collection' ? badgeText(todayCount) : null;
              return (
                <Animated.View
                  key={item.key}
                  entering={reduce?undefined:FadeInLeft.duration(DURATION.screen).delay(Math.min(index,4)*DURATION.stagger).reduceMotion(ReduceMotion.System)}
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
                    <View style={[styles.itemIcon, active && styles.itemIconActive]}>
                      <Ionicons
                        name={item.icon as keyof typeof Ionicons.glyphMap}
                        size={20}
                        color={item.key === 'daily-income' ? colors.income : active ? colors.primary : colors.textSecondary}
                      />
                    </View>
                    <Text style={[styles.itemText, active && styles.itemTextActive]} numberOfLines={2}>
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
            <PressableScale accessibilityRole="button" accessibilityLabel="Log out" onPress={logout} style={styles.logout}>
              <Ionicons name="log-out-outline" size={20} color={colors.expense} />
              <Text style={styles.logoutText} numberOfLines={1}>Log out</Text>
            </PressableScale>
            <Text style={styles.footerVersion}>Version {version}</Text>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  root: { flex: 1, flexDirection: 'row' },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.overlay },
  panel: { backgroundColor: colors.background, height: '100%', borderTopRightRadius: 24, borderBottomRightRadius: 24, borderRightWidth: 1, borderColor: colors.cardBorder },
  header: { paddingHorizontal: 20, paddingTop: space.xs, paddingBottom: space.sm, gap: space.xs, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.border },
  brand: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  brandName: { textAlign: 'center', color: colors.textPrimary, fontWeight: fonts.semiBold, fontSize: typeScale.heading },
  userName: { color: colors.textPrimary, fontWeight: fonts.medium, fontSize: typeScale.body, marginTop: space.xs, textAlign: 'center', alignSelf: 'stretch' },
  rolePill: { alignSelf: 'center', paddingHorizontal: 12, paddingVertical: space.xxs, borderRadius: 999, backgroundColor: colors.primaryPale },
  roleText: { color: colors.primaryDark, fontWeight: fonts.semiBold, fontSize: typeScale.caption },
  quickRow: { flexDirection: 'row', flexWrap:'wrap', paddingHorizontal: 20, paddingTop: 12, gap: space.xs },
  quickBtn: { flexDirection: 'row', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: 16, alignItems: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder },
  quickText: { color: colors.primary, fontWeight: fonts.semiBold, fontSize: typeScale.body },
  list: { paddingHorizontal: 12, paddingVertical: 12, gap: space.xxs },
  separator: { height: 1, backgroundColor: colors.border, marginVertical: space.xs, marginHorizontal: space.xs },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 12, borderRadius: 16, overflow: 'hidden' },
  itemActive: { backgroundColor: colors.primaryPale },
  indicator: { position: 'absolute', left: 0, top: 14, bottom: 14, width: 4, borderRadius: 2, backgroundColor: colors.primary },
  itemIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  itemIconActive: { backgroundColor: colors.card },
  itemText: { flex: 1, color: colors.textPrimary, fontWeight: fonts.medium, fontSize: typeScale.body },
  itemTextActive: { color: colors.primaryDark, fontWeight: fonts.semiBold },
  badge: { minWidth: 24, minHeight: 24, borderRadius: 12, paddingHorizontal: 7, backgroundColor: colors.primaryButton, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: colors.onPrimary, fontWeight: fonts.bold, fontSize: typeScale.caption },
  footer: { paddingHorizontal: space.sm, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border, gap: space.xs },
  footerVersion: { color: colors.textSecondary, fontWeight: fonts.regular, fontSize: typeScale.caption, textAlign: 'center' },
  logout: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs, minHeight: 52, borderRadius: 16, borderWidth: 1, borderColor: colors.expense },
  logoutText: { color: colors.expense, fontWeight: fonts.semiBold, fontSize: typeScale.body },
});
