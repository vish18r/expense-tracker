import {actionSurface} from '../theme';
import {scale as typeScale} from '../typography';
import { space } from '../ui/designTokens';
import { AppText as Text } from '../ui/AppText';
import {useAnimationsOn} from '../ui/useMotionOn';
import { withScreen } from '../ui/Screen';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, { useAnimatedStyle,  useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fetchCategoryBudget, type CategoryBudget } from '../api/insights';
import Confetti from '../components/add/Confetti';

import { formatMoney, monthLabel, todayISO } from '../format';
import { useStyles, useTheme } from '../themeMode';
import { fonts, type Palette } from '../theme';
import AnimatedNumber from '../ui/AnimatedNumber';
import PressableScale from '../ui/PressableScale';
import Stagger from '../ui/Stagger';
import { haptic } from '../ui/motion';

function prettyDate(iso: string): string {
  if (iso === todayISO()) return 'Today';
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${monthLabel(`${y}-${String(m).padStart(2, '0')}`).split(' ')[0].slice(0, 3)} ${y}`;
}

function SuccessScreen() {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const { amount, type, category, date, status } = useLocalSearchParams<{ amount?: string; type?: string; category?: string; date?: string; status?: string }>();
  const savedOffline = status === 'offline';
  const insets = useSafeAreaInsets();
  const reduce = !useAnimationsOn();
  const value = Number(amount) || 0;
  const isExpense = type !== 'income';
  const cat = category ?? 'Other';
  const day = date ?? todayISO();
  const [budget, setBudget] = useState<CategoryBudget | null>(null);

  const scale = useSharedValue(reduce ? 1 : 0);
  const ring = useSharedValue(reduce ? 1 : 0);
  const barW = useSharedValue(0);
  const accent = isExpense ? colors.expenseFill : colors.income;

  useEffect(() => {
    haptic.success();
    if (!reduce) {
      ring.value = withTiming(1, { duration: 600 });
      scale.value = withDelay(150, withSpring(1, { damping: 9, stiffness: 140 }));
    }
  }, [reduce, scale, ring]);

  useEffect(() => {
    if (!isExpense) return;
    let alive = true;
    fetchCategoryBudget(day.slice(0, 7), cat).then((b) => {
      if (!alive) return;
      setBudget(b);
      if (b) barW.value = withTiming(Math.min(Math.max(b.percentUsed, 0), 100), { duration: reduce ? 0 : 700 });
    });
    return () => {
      alive = false;
    };
  }, [isExpense, day, cat, reduce, barW]);

  const circle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }], opacity: scale.value }));
  const ringStyle = useAnimatedStyle(() => ({ transform: [{ scale: 0.6 + ring.value * 0.8 }], opacity: (1 - ring.value) * 0.6 }));
  const bar = useAnimatedStyle(() => ({transform:[{scaleX:barW.value/100}]}));
  const over = budget ? budget.percentUsed >= 100 : false;

  return (
    <View style={styles.screen}>
      <View style={styles.hero}>
        <View style={[styles.close, { top: insets.top + 8 }]}>
          <PressableScale accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.replace('/home')} style={styles.closeBtn}>
            <Ionicons name="close" size={20} color={colors.textPrimary} />
          </PressableScale>
        </View>
        <View style={styles.circleWrap}>
          <Confetti count={40} />
          <Animated.View pointerEvents="none" style={[styles.ring, { borderColor: accent }, ringStyle]} />
          <Animated.View style={[styles.circle, { backgroundColor: accent, shadowColor: colors.primary }, circle]}>
            <Ionicons name="checkmark" size={48} color={colors.onPrimary} />
          </Animated.View>
        </View>
      </View>

      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]} showsVerticalScrollIndicator={false}>
        <Stagger index={0}>
          <Text style={styles.title} accessibilityRole="header">Transaction Successful</Text>
          <Text style={styles.subtitle}>{isExpense ? 'Expense' : 'Income'} added successfully</Text>
        </Stagger>

        <Stagger index={1} style={styles.card}>
          <Row label="Amount" right={<AnimatedNumber value={value} format={formatMoney} style={styles.rowValueBold} />} />
          <Row label="Type" right={<Text style={[styles.rowValue, { color: accent }]}>{isExpense ? 'Expense' : 'Income'}</Text>} />
          <Row label="Category" right={<Text style={styles.rowValue}>{cat}</Text>} />
          <Row label="Date" right={<Text style={styles.rowValue}>{prettyDate(day)}</Text>} />

          {isExpense && budget ? (
            <View style={styles.budget}>
              <View style={styles.budgetTop}>
                <Text style={styles.rowLabel}>{cat} budget left</Text>
                <Text style={[styles.rowValueBold, over && { color: colors.expense }]}>
                  {over ? 'Over budget' : formatMoney(budget.remaining)}
                </Text>
              </View>
              <View style={styles.track}>
                <Animated.View style={[styles.fill, {width:'100%',transformOrigin:'left'}, over && { backgroundColor: colors.expenseFill }, bar]} />
              </View>
            </View>
          ) : null}
        </Stagger>

        <Stagger index={2} style={styles.actions}>
          <Text style={[styles.statusText, savedOffline && { color: colors.warning }]} accessibilityLiveRegion="polite">
            {savedOffline ? 'Saved Offline – Sync Pending' : 'Saved on this phone · syncing to your account'}
          </Text>
          <PressableScale accessibilityRole="button" onPress={() => router.replace('/home')} style={styles.primaryBtn}>
            <Text style={styles.primaryText}>Done</Text>
          </PressableScale>
          <PressableScale accessibilityRole="button" onPress={() => router.replace('/add')} style={styles.linkBtn}>
            <Text style={styles.linkText}>Add another transaction</Text>
          </PressableScale>
        </Stagger>
      </ScrollView>
    </View>
  );
}

function Row({ label, right }: { label: string; right: React.ReactNode }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      {right}
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  hero: { height: 260, alignItems: 'center', justifyContent: 'center' },
  close: { position: 'absolute', left: 16 },
  closeBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: 'center', justifyContent: 'center' },
  circleWrap: { width: 96, height: 96, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 96, height: 96, borderRadius: 48, borderWidth: 3 },
  circle: { width: 96, height: 96, borderRadius: 48, borderWidth: 4, borderColor: colors.onPrimaryMuted, alignItems: 'center', justifyContent: 'center', shadowOpacity: 0.3, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  statusText: { fontWeight: fonts.medium, fontSize: typeScale.caption, color: colors.textSecondary, textAlign: 'center' },
  body: { paddingHorizontal: 20, gap: space.md, marginTop: -8 },
  title: { fontWeight: fonts.bold, fontSize: typeScale.title, color: colors.textPrimary, textAlign: 'center' },
  subtitle: { fontWeight: fonts.regular, fontSize: typeScale.body, color: colors.textSecondary, textAlign: 'center', marginTop: space.xs },
  card: { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, padding: space.sm, gap: space.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowLabel: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary },
  rowValue: { fontWeight: fonts.medium, fontSize: typeScale.body, color: colors.textPrimary },
  rowValueBold: { fontWeight: fonts.semiBold, fontSize: typeScale.body, color: colors.textPrimary, fontVariant: ['tabular-nums'] },
  budget: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.cardBorder, paddingTop: space.sm, gap: space.xs },
  budgetTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.primaryPale, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.primary },
  actions: { gap: space.xs },
  primaryBtn: { minHeight: 52, borderRadius: 16, ...actionSurface(colors), alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontWeight: fonts.semiBold, color: colors.blackTheme ? colors.textPrimary : colors.onPrimary, fontSize: typeScale.body },
  linkBtn: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  linkText: { fontWeight: fonts.semiBold, color: colors.primary, fontSize: typeScale.body },
});

export default withScreen(SuccessScreen);
