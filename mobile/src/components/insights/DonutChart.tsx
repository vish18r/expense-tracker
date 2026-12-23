import {scale as typeScale} from '../../typography';
import { AppText as Text } from '../../ui/AppText';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { MOTION, SPRING } from '../../motion';
import { useAnimationsOn } from '../../ui/useMotionOn';
import { useTheme } from '../../themeMode';
import { formatMoney } from '../../format';
import { fonts } from '../../theme';

export type DonutSlice = { label: string; value: number; color: string };

/** Share-by-category donut. The ring spins into place with a spring and the centre shows the total. */
export default function DonutChart({ slices, size = 180, stroke = 22 }: { slices: DonutSlice[]; size?: number; stroke?: number }) {
  const colors = useTheme();
  const on = useAnimationsOn();
  const spin = useSharedValue(on ? -120 : 0);
  const fade = useSharedValue(on ? 0 : 1);
  const total = slices.reduce((sum, s) => sum + Math.max(0, s.value), 0);

  useEffect(() => {
    spin.value = on ? withSpring(0, SPRING.gentle) : 0;
    fade.value = on ? withTiming(1, { duration: MOTION.base }) : 1;
  }, [on, total, spin, fade]);

  const ringStyle = useAnimatedStyle(() => ({ opacity: fade.value, transform: [{ rotate: `${spin.value}deg` }] }));

  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const cx = size / 2;
  let start = 0;
  const arcs = total > 0
    ? slices.filter((s) => s.value > 0).map((s) => {
        const len = (s.value / total) * circumference;
        const arc = { ...s, len, start };
        start += len;
        return arc;
      })
    : [];

  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={`Share by category, total ${formatMoney(total)}`}
      style={{ width: size, height: size, alignSelf: 'center' }}
    >
      <Animated.View style={[{ width: size, height: size }, ringStyle]}>
        <Svg width={size} height={size}>
          <Circle cx={cx} cy={cx} r={r} stroke={colors.border} strokeWidth={stroke} fill="none" />
          {arcs.map((a) => (
            <Circle
              key={a.label}
              cx={cx}
              cy={cx}
              r={r}
              stroke={a.color}
              strokeWidth={stroke}
              fill="none"
              strokeDasharray={`${Math.max(a.len - 3, 0.5)} ${circumference}`}
              transform={`rotate(${(a.start / circumference) * 360 - 90} ${cx} ${cx})`}
            />
          ))}
        </Svg>
      </Animated.View>
      <View style={[StyleSheet.absoluteFill, styles.centre]} pointerEvents="none">
        <Text style={[styles.caption, { color: colors.textSecondary }]}>Total</Text>
        <Text style={[styles.total, { color: colors.textPrimary }]}>{formatMoney(total)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  centre: { alignItems: 'center', justifyContent: 'center' },
  caption: { fontWeight: fonts.regular, fontSize: typeScale.caption },
  total: { fontWeight: fonts.bold, fontSize: typeScale.heading, fontVariant: ['tabular-nums'] },
});
