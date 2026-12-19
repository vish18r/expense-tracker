import { AI_NAME } from '../brand';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useStyles, useTheme } from '../themeMode';
import type { Palette } from '../theme';
type BottomTabBarProps = { state: { index: number; routes: { name: string }[] } };
import { Ionicons } from '@expo/vector-icons';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CoinMark } from './Logo';
import PressableScale from './PressableScale';
import { DURATION, haptic } from './motion';

const BAR_H = 64;
const SLOT = 64;
const CIRCLE = 44;

// Visual slot order: Home, Insights, [+ Add], Profile.
const SLOTS = ['home', 'dashboard', '__add__', 'profile'] as const;
const ICONS: Record<string, { on: keyof typeof Ionicons.glyphMap; off: keyof typeof Ionicons.glyphMap; label: string }> = {
  home: { on: 'home', off: 'home-outline', label: 'Home' },
  dashboard: { on: 'stats-chart', off: 'stats-chart-outline', label: 'Insights' },
  profile: { on: 'person', off: 'person-outline', label: 'Profile' },
};

export const TAB_BAR_HEIGHT = BAR_H;

export default function TabBar({ state }: BottomTabBarProps) {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const activeName = state.routes[state.index]?.name;
  const activeSlot = Math.max(0, SLOTS.indexOf(activeName as (typeof SLOTS)[number]));
  const x = useSharedValue(activeSlot);

  useEffect(() => {
    x.value = withTiming(activeSlot, { duration: reduce ? 0 : DURATION.screen });
  }, [activeSlot, reduce, x]);

  const indicator = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * SLOT + (SLOT - CIRCLE) / 2 }] }));

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      <View style={styles.bar}>
        <Animated.View style={[styles.indicator, indicator]} />
        {SLOTS.map((slot) => {
          if (slot === '__add__') {
            return (
              <PressableScale
                key={slot}
                accessibilityRole="button"
                accessibilityLabel="Add transaction"
                style={styles.slot}
                onPress={() => {
                  haptic.light();
                  router.push('/add');
                }}
              >
                <View style={styles.addBtn}>
                  <Ionicons name="add" size={26} color={colors.onPrimary} />
                </View>
              </PressableScale>
            );
          }
          const meta = ICONS[slot];
          const focused = activeName === slot;
          return (
            <Pressable
              key={slot}
              accessibilityRole="tab"
              accessibilityLabel={meta.label}
              accessibilityState={{ selected: focused }}
              style={styles.slot}
              onPress={() => {
                haptic.light();
                if (!focused) router.navigate(('/' + slot) as '/home');
              }}
            >
              <Ionicons name={focused ? meta.on : meta.off} size={22} color={focused ? colors.primary : colors.textSecondary} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Floating AI button, sits bottom-right above the tab bar. */
export function AiFab() {
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`Open ${AI_NAME}`}
      onPress={() => {
        haptic.light();
        router.push('/ai-chat');
      }}
      style={[styles.fab, { bottom: Math.max(insets.bottom, 10) + BAR_H + 12 }]}
    >
      <CoinMark size={28} />
    </PressableScale>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  bar: {
    width: SLOT * 4,
    height: BAR_H,
    borderRadius: BAR_H / 2,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 10,
    shadowColor: colors.black,
    shadowOpacity: 0.3,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  slot: { width: SLOT, height: BAR_H, alignItems: 'center', justifyContent: 'center' },
  indicator: {
    position: 'absolute',
    top: (BAR_H - CIRCLE) / 2,
    left: 0,
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    backgroundColor: colors.primaryPale,
  },
  addBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  fab: {
    position: 'absolute',
    right: 12,
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 12,
    shadowColor: colors.primary,
    shadowOpacity: 0.5,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
  },
});
