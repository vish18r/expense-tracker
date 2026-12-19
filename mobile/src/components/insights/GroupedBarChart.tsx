import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { formatMoney } from '../../format';
import { useStyles, useTheme } from '../../themeMode';
import type { Palette } from '../../theme';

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
  const h = useSharedValue(0);
  useEffect(() => {
    const target = max > 0 ? Math.max((value / max) * CHART_HEIGHT, value > 0 ? 3 : 0) : 0;
    h.value = withDelay(reduce ? 0 : index * 40, withTiming(target, { duration: reduce ? 0 : 500 }));
  }, [value, max, index, reduce, h]);
  const style = useAnimatedStyle(() => ({ height: h.value }));
  return (
    <View style={styles.barSlot}>
      <Text style={styles.barValue} numberOfLines={1}>{value > 0 ? shortMoney(value) : ''}</Text>
      <Animated.View style={[styles.bar, { backgroundColor: color }, style]} />
    </View>
  );
}

/** Two bars per category: this period (blue) and the previous period (light blue). Value labels sit on the bars. */
export default function GroupedBarChart({ rows, currentLabel, previousLabel }: { rows: GroupedRow[]; currentLabel: string; previousLabel: string }) {
  const reduce = useReducedMotion();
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
      {rows.length === 0 ? <Text style={styles.empty}>No spending to compare yet.</Text> : null}
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  legend: { flexDirection: 'row', gap: 16, marginBottom: 12, flexWrap: 'wrap' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 12, height: 12, borderRadius: 3 },
  legendText: { fontSize: 12, color: colors.textSecondary },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  group: { flex: 1, alignItems: 'center', gap: 6 },
  pair: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: CHART_HEIGHT + 20 },
  barSlot: { alignItems: 'center', justifyContent: 'flex-end', width: 22 },
  bar: { width: 16, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  barValue: { fontSize: 9, color: colors.textPrimary, marginBottom: 2, width: 40, textAlign: 'center' },
  groupLabel: { fontSize: 11, color: colors.textSecondary, textAlign: 'center', minHeight: 28 },
  empty: { color: colors.textSecondary, textAlign: 'center', paddingVertical: 16 },
});
