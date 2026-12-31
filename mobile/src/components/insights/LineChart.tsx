import {scale as typeScale} from '../../typography';
import { AppText as Text } from '../../ui/AppText';
import { space } from '../../ui/designTokens';
import { useAnimationsOn } from '../../ui/useMotionOn';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Animated, { runOnJS, useAnimatedProps, useSharedValue, withTiming, Easing } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { haptic } from '../../ui/motion';
import { formatMoney } from '../../format';
import { useStyles, useTheme } from '../../themeMode';
import { fonts, type Palette } from '../../theme';
import type { SeriesPoint } from '../../utils/chartBuckets';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const HEIGHT = 170;
const PAD_Y = 14;

/** Nearest point index for a touch x. Runs on the UI thread. */
function pickIndex(x: number, stepX: number, count: number): number {
  'worklet';
  if (count === 0 || stepX <= 0) return 0;
  return Math.max(0, Math.min(count - 1, Math.round(x / stepX)));
}

type Props = { points: SeriesPoint[]; color?: string };

/** Smooth line chart that draws itself in whenever `points` changes. */
export default function LineChart({ points, color }: Props) {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const lineColor = color ?? colors.primary;
  const reduce = !useAnimationsOn();
  const [width, setWidth] = useState(0);
  const progress = useSharedValue(0);
  const [active, setActive] = useState<number | null>(null);
  const lastTick = useRef<number | null>(null);
  const stepX = points.length > 1 && width > 0 ? width / (points.length - 1) : 0;
  const count = points.length;
  const pick = (i: number | null) => {
    setActive(i);
    if (i === null) {
      lastTick.current = null;
      return;
    }
    if (i !== lastTick.current) {
      lastTick.current = i;
      haptic.light();
    }
  };
  const scrub = Gesture.Pan()
    .activeOffsetX([-6, 6])
    .failOffsetY([-12, 12])
    .onStart((e) => {
      runOnJS(pick)(pickIndex(e.x, stepX, count));
    })
    .onUpdate((e) => {
      runOnJS(pick)(pickIndex(e.x, stepX, count));
    })
    .onEnd(() => {
      runOnJS(pick)(null);
    });

  const { line, area, length } = useMemo(() => {
    if (width === 0 || points.length === 0) return { line: '', area: '', length: 0 };
    const max = Math.max(...points.map((p) => p.value), 1);
    const stepX = points.length > 1 ? width / (points.length - 1) : 0;
    const xy = points.map((p, i) => ({
      x: points.length > 1 ? i * stepX : width / 2,
      y: PAD_Y + (1 - p.value / max) * (HEIGHT - PAD_Y * 2),
    }));
    let d = `M ${xy[0].x} ${xy[0].y}`;
    let len = 0;
    for (let i = 1; i < xy.length; i++) {
      const prev = xy[i - 1];
      const cur = xy[i];
      const mx = (prev.x + cur.x) / 2;
      d += ` C ${mx} ${prev.y}, ${mx} ${cur.y}, ${cur.x} ${cur.y}`;
      len += Math.hypot(cur.x - prev.x, cur.y - prev.y) * 1.15;
    }
    const a = `${d} L ${xy[xy.length - 1].x} ${HEIGHT} L ${xy[0].x} ${HEIGHT} Z`;
    return { line: d, area: a, length: Math.max(len, 1) };
  }, [points, width]);

  useEffect(() => {
    progress.value = 0;
    progress.value = withTiming(1, { duration: reduce ? 0 : 800, easing: Easing.out(Easing.cubic) });
  }, [points, width, reduce, progress]);

  const lineProps = useAnimatedProps(() => ({
    strokeDasharray: [length, length],
    strokeDashoffset: length * (1 - progress.value),
  }));
  const areaProps = useAnimatedProps(() => ({ opacity: progress.value * 0.9 }));

  const first = points[0]?.label;
  const mid = points[Math.floor(points.length / 2)]?.label;
  const last = points[points.length - 1]?.label;

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={styles.wrap}>
      <GestureDetector gesture={scrub}>
      <View style={{ height: HEIGHT }}>
      {width > 0 && line ? (
        <Svg width={width} height={HEIGHT}>
          <AnimatedPath d={area} fill={lineColor} fillOpacity={0.14} animatedProps={areaProps} />
          <AnimatedPath
            d={line}
            fill="none"
            stroke={lineColor}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            animatedProps={lineProps}
          />
        </Svg>
      ) : (
        <View style={{ height: HEIGHT }} />
      )}
        {active !== null && points[active] && stepX > 0 ? (
          <View pointerEvents="none" style={[styles.tip, { left: Math.min(Math.max(active * stepX - 56, 0), width - 112) }]}>
            <Text style={styles.tipLabel}>{points[active].label}</Text>
            <Text style={styles.tipValue}>{formatMoney(points[active].value)}</Text>
          </View>
        ) : null}
      </View>
      </GestureDetector>
      <View style={styles.axis} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text style={styles.axisText}>{first}</Text>
        <Text style={styles.axisText}>{points.length > 2 ? mid : ''}</Text>
        <Text style={styles.axisText}>{last}</Text>
      </View>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  wrap: { width: '100%' },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.xs },
  axisText: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary },
  tip: { position: 'absolute', top: 0, width: 112, paddingVertical: space.xs, paddingHorizontal: 12, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder },
  tipLabel: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary },
  tipValue: { fontWeight: fonts.semiBold, fontSize: typeScale.body, color: colors.textPrimary, fontVariant: ['tabular-nums'] },
});
