import {scale as typeScale} from '../../typography';
import { AppText as Text } from '../../ui/AppText';
import { space } from '../../ui/designTokens';
import {DURATION as timings} from '../../motion';
import {useAnimationsOn} from '../../ui/useMotionOn';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { formatMoney } from '../../format';
import { useStyles, useTheme } from '../../themeMode';
import type { Palette } from '../../theme';

type Props = { days: { label: string; total: number }[]; lastWeekTotal: number };

const MAX_H = 64;

function Bar({ value, max, index, highlight }: { value: number; max: number; index: number; highlight: boolean }) {
  const reduce = !useAnimationsOn();
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const h = useSharedValue(0);
  const target = max > 0 ? Math.max(4, (value / max) * MAX_H) : 4;
  useEffect(() => {
    h.value = reduce ? target : withDelay(index * 60, withTiming(target, { duration: timings.pulse }));
  }, [target, index, reduce, h]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: target ? Math.max(0,h.value/target) : 0 }] }));
  return (
    <Animated.View
      style={[styles.bar, { height:target,transformOrigin:'bottom',backgroundColor: highlight ? colors.primary : colors.primaryLight, opacity: highlight ? 1 : 0.45 }, style]}
    />
  );
}

export default function WeekSpendCard({ days, lastWeekTotal }: Props) {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const total = days.reduce((s, d) => s + d.total, 0);
  const max = Math.max(...days.map((d) => d.total), 0);
  const maxIdx = days.findIndex((d) => d.total === max && max > 0);
  let pill: { text: string; good: boolean } | null = null;
  if (lastWeekTotal > 0) {
    const pct = Math.round(((total - lastWeekTotal) / lastWeekTotal) * 100);
    pill = pct <= 0 ? { text: `${Math.abs(pct)}% less than last week`, good: true } : { text: `${pct}% more than last week`, good: false };
  }
  return (
    <View style={styles.card} accessible accessibilityLabel={`Spending this week ${formatMoney(total)}${pill ? ', ' + pill.text : ''}`}>
      <Text style={styles.title}>Spending this week</Text>
      <View style={styles.body}>
        <View style={{ flex: 1 }}>
          <Text style={styles.total} numberOfLines={1} adjustsFontSizeToFit>{formatMoney(total)}</Text>
          {pill ? (
            <View style={[styles.pill, { backgroundColor: pill.good ? colors.incomePale : colors.expensePale }]}>
              <Text style={[styles.pillText, { color: pill.good ? colors.income : colors.expense }]}>{pill.text}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.bars}>
          {days.map((d, i) => (
            <View key={i} style={styles.barCol}>
              <View style={styles.barSlot}>
                <Bar value={d.total} max={max} index={i} highlight={i === maxIdx} />
              </View>
              <Text style={styles.barLabel}>{d.label}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  card: { backgroundColor: colors.cardBg, borderRadius: 20, padding: space.sm, marginTop: 14 },
  title: { fontSize: typeScale.body, fontWeight: '700', color: colors.textPrimary },
  body: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 10, gap: 12 },
  total: { fontSize: typeScale.title, fontWeight: '800', color: colors.textPrimary },
  pill: { alignSelf: 'flex-start', borderRadius: 12, paddingHorizontal: 10, paddingVertical: space.xxs, marginTop: space.xs },
  pillText: { fontSize: typeScale.small, fontWeight: '700' },
  bars: { flexDirection: 'row', gap: 6 },
  barCol: { alignItems: 'center', width: 16 },
  barSlot: { height: MAX_H, justifyContent: 'flex-end' },
  bar: { width: 10, borderRadius: 5 },
  barLabel: { fontSize: typeScale.small, color: colors.textSecondary, marginTop: space.xxs },
});
