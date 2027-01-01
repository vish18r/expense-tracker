import { EmptyState } from '../../ui/kit';
import {scale as typeScale} from '../../typography';
import { AppText as Text } from '../../ui/AppText';
import { space } from '../../ui/designTokens';
import { SPRING } from '../../motion';
import { useAnimationsOn } from '../../ui/useMotionOn';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';
import { formatMoney } from '../../format';
import { useStyles, useTheme } from '../../themeMode';
import { fonts, type Palette } from '../../theme';

export type GroupedRow = { label: string; current: number; previous: number };

const CHART_HEIGHT = 150;

/** Short money text for bar labels, so it fits above a narrow bar on a 360 px screen. */
function shortMoney(n: number): string {
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  if (n >= 1000) return `₹${(n / 1000).toFixed(1)}k`;
  return `₹${Math.round(n)}`;
}

function Bar({ value, max, color, index, reduce }: { value: number; max: number; color: string; index: number; reduce: boolean | undefined }) {
  const styles = useStyles(makeStyles);
const target = max > 0 ? Math.max((value / max) * CHART_HEIGHT, value > 0 ? 3 : 0) : 0;
  const h = useSharedValue(0);
  useEffect(() => {
    h.value = reduce ? target : withDelay(index * 40, withSpring(target, SPRING.gentle));
  }, [value, max, index, reduce, h]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: target ? Math.max(0,h.value/target) : 0 }] }));
  return (
    <View style={styles.barSlot}>
      <Text style={styles.barValue} numberOfLines={1}>{value > 0 ? shortMoney(value) : ''}</Text>
      <Animated.View style={[styles.bar, { height:target,transformOrigin:'bottom',backgroundColor: color }, style]} />
    </View>
  );
}

/** Two bars per category: this period (primary) and the previous period (soft). Value labels sit above the bars. */
export default function GroupedBarChart({ rows, currentLabel, previousLabel }: { rows: GroupedRow[]; currentLabel: string; previousLabel: string }) {
  const reduce = !useAnimationsOn();
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const CURRENT_COLOR = colors.primary;
  const PREVIOUS_COLOR = colors.primaryLight;
  const max = rows.reduce((m, r) => Math.max(m, r.current, r.previous), 0);
  return (
    <View>
      <View style={styles.legend}>
        <View style={styles.legendItem}><View style={[styles.swatch, { backgroundColor: CURRENT_COLOR }]} /><Text style={styles.legendText}>{currentLabel}</Text></View>
        <View style={styles.legendItem}><View style={[styles.swatch, { backgroundColor: PREVIOUS_COLOR }]} /><Text style={styles.legendText}>{previousLabel}</Text></View>
      </View>
      <View style={styles.chart}>
        {rows.map((r, i) => (
          <View key={r.label} style={styles.group} accessibilityLabel={`${r.label}: ${formatMoney(r.current)} now, ${formatMoney(r.previous)} before`}>
            <View style={styles.pair}>
              <Bar value={r.current} max={max} color={CURRENT_COLOR} index={i} reduce={reduce} />
              <Bar value={r.previous} max={max} color={PREVIOUS_COLOR} index={i} reduce={reduce} />
            </View>
            <Text style={styles.groupLabel} numberOfLines={2}>{r.label}</Text>
          </View>
        ))}
      </View>
      {rows.length === 0 ? <EmptyState icon="bar-chart-outline" title="No spending to compare yet." /> : null}
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  legend: { flexDirection: 'row', gap: space.sm, marginBottom: 12, flexWrap: 'wrap' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  swatch: { width: 12, height: 12, borderRadius: 4 },
  legendText: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  group: { flex: 1, alignItems: 'center', gap: space.xs },
  pair: { flexDirection: 'row', alignItems: 'flex-end', gap: space.xxs, height: CHART_HEIGHT + 20 },
  barSlot: { alignItems: 'center', justifyContent: 'flex-end', width: 24 },
  bar: { width: 16, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  barValue: { fontWeight: fonts.medium, fontSize: typeScale.small, color: colors.textPrimary, marginBottom: space.xxs, width: 44, textAlign: 'center', fontVariant: ['tabular-nums'] },
  groupLabel: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary, textAlign: 'center', minHeight: 32 },
  empty: { fontWeight: fonts.regular, fontSize: typeScale.body, color: colors.textSecondary, textAlign: 'center', paddingVertical: space.sm },
});
