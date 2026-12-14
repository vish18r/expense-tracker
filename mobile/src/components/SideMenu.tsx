import { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { countPendingNotificationCandidates } from '../db';
import { colors } from '../theme/colors';
import { CoinMark } from '../ui/Logo';
import PressableScale from '../ui/PressableScale';
import { DURATION, haptic } from '../ui/motion';

type Item = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  href: string;
  tab?: boolean;
  badge?: 'captured';
};

const ITEMS: Item[] = [
  { icon: 'home-outline', label: 'Home', href: '/home', tab: true },
  { icon: 'stats-chart-outline', label: 'Dashboard', href: '/dashboard', tab: true },
  { icon: 'chatbubble-ellipses-outline', label: 'Import messages', href: '/import-sms' },
  { icon: 'pricetags-outline', label: 'Categories', href: '/categories' },
  { icon: 'flash-outline', label: 'Captured payments', href: '/import-notifications', badge: 'captured' },
  { icon: 'scan-outline', label: 'Scan receipt', href: '/scan-receipt' },
  { icon: 'notifications-outline', label: 'Notifications', href: '/notifications' },
  { icon: 'pie-chart-outline', label: 'Budget planner', href: '/budget-planner' },
  { icon: 'flag-outline', label: 'Savings goals', href: '/savings-goals' },
  { icon: 'settings-outline', label: 'Settings', href: '/settings' },
  { icon: 'person-outline', label: 'Profile', href: '/profile', tab: true },
];

const PROFILE_CACHE_KEY = 'profile_cache_v1';

type Props = { visible: boolean; onClose: () => void };

/** Slide-in left drawer with every main screen of the app. */
export default function SideMenu({ visible, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reduce = useReducedMotion();
  const panelWidth = Math.min(320, Math.round(width * 0.82));
  const progress = useSharedValue(0);
  const [mounted, setMounted] = useState(visible);
  const [who, setWho] = useState<{ name: string; email: string } | null>(null);
  const [captured, setCaptured] = useState(0);

  const unmount = useCallback(() => setMounted(false), []);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      progress.value = withTiming(1, { duration: reduce ? 0 : DURATION.screen });
      SecureStore.getItemAsync(PROFILE_CACHE_KEY)
        .then((raw) => {
          if (!raw) return;
          const m = JSON.parse(raw) as { firstName?: string; lastName?: string; email?: string };
          setWho({ name: `${m.firstName ?? ''} ${m.lastName ?? ''}`.trim(), email: m.email ?? '' });
        })
        .catch(() => {});
      countPendingNotificationCandidates().then(setCaptured).catch(() => {});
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

  const overlayStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const panelStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: (progress.value - 1) * panelWidth }],
  }));

  const go = (item: Item) => {
    haptic.light();
    onClose();
    if (item.tab) router.navigate(item.href as '/home');
    else router.push(item.href as '/settings');
  };

  if (!mounted) return null;

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Animated.View style={[styles.overlay, overlayStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close menu" />
        </Animated.View>
        <Animated.View
          style={[styles.panel, { width: panelWidth, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }, panelStyle]}
          accessibilityViewIsModal
        >
          <View style={styles.brand}>
            <CoinMark size={40} />
            <View style={{ flex: 1 }}>
              <Text style={styles.brandName}>Expense Tracker</Text>
              {who?.name ? <Text style={styles.who} numberOfLines={1}>{who.name}</Text> : null}
              {who?.email ? <Text style={styles.email} numberOfLines={1}>{who.email}</Text> : null}
            </View>
          </View>
          <ScrollView showsVerticalScrollIndicator={false}>
            {ITEMS.map((item) => (
              <PressableScale
                key={item.href}
                accessibilityRole="button"
                accessibilityLabel={item.label}
                onPress={() => go(item)}
                style={styles.item}
              >
                <Ionicons name={item.icon} size={22} color={colors.inkText} />
                <Text style={styles.itemText}>{item.label}</Text>
                {item.badge === 'captured' && captured > 0 ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{captured > 9 ? '9+' : captured}</Text>
                  </View>
                ) : null}
              </PressableScale>
            ))}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row' },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.overlay },
  panel: { backgroundColor: colors.ink, paddingHorizontal: 16, height: '100%' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 18, marginBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.onDarkFaint },
  brandName: { color: colors.inkText, fontSize: 17, fontWeight: '700' },
  who: { color: colors.inkText, fontSize: 13, marginTop: 2 },
  email: { color: colors.inkMuted, fontSize: 12 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48, paddingHorizontal: 8, borderRadius: 12 },
  itemText: { flex: 1, color: colors.inkText, fontSize: 15, fontWeight: '500' },
  badge: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: colors.expenseRed, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: colors.white, fontSize: 11, fontWeight: '800' },
});
