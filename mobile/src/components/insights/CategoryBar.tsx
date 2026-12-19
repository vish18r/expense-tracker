import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import CategoryGlyph from '../../ui/CategoryGlyph';
import { categoryStyle } from '../../categoryStyle';
import { formatMoney } from '../../format';
import { useStyles } from '../../themeMode';
import type { Palette } from '../../theme';
import PressableScale from '../../ui/PressableScale';

type Props = { category: string; amount: number; percent: number; index: number; onPress: () => void };

export default function CategoryBar({ category, amount, percent, index, onPress }: Props) {
  const reduce = useReducedMotion();
  const styles = useStyles(makeStyles);
  const w = useSharedValue(0);
  useEffect(() => {
    w.value = withDelay(reduce ? 0 : index * 60, withTiming(amount > 0 ? Math.min(Math.max(percent, 2), 100) : 0, { duration: reduce ? 0 : 600 }));
  }, [percent, amount, index, reduce, w]);
  const fill = useAnimatedStyle(() => ({ width: `${w.value}%` }));
  const catStyle = categoryStyle(category);

  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${category}, ${formatMoney(amount)}, ${Math.round(percent)} percent. Show transactions`}
      style={styles.card}
    >
      <View style={[styles.iconWrap, { backgroundColor: catStyle.color }]}>
        <CategoryGlyph name={category} size={22} color={catStyle.onColor} />
      </View>
      <View style={styles.body}>
        <View style={styles.top}>
          <Text style={styles.name} numberOfLines={1}>{category}</Text>
          <Text style={styles.amount}>{formatMoney(amount)}</Text>
        </View>
        <View style={styles.track}>
          <Animated.View style={[styles.fill, fill, { backgroundColor: catStyle.color }]} />
        </View>
        <Text style={styles.percent}>{Math.round(percent)}%</Text>
      </View>
    </PressableScale>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.cardBg, borderRadius: 16, padding: 12, marginBottom: 10, minHeight: 64 },
  iconWrap: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.trackBg, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  icon: { fontSize: 20 },
  body: { flex: 1 },
  top: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  name: { fontSize: 14, fontWeight: '600', color: colors.textPrimary, flexShrink: 1 },
  amount: { fontSize: 14, fontWeight: '700', color: colors.textPrimary },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.trackBg, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.primary },
  percent: { fontSize: 11, color: colors.textSecondary, textAlign: 'right', marginTop: 3 },
});
