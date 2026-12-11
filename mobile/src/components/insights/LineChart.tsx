import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import Animated, { useAnimatedProps, useReducedMotion, useSharedValue, withTiming, Easing } from 'react-native-reanimated';
import { colors } from '../../theme/colors';
import type { SeriesPoint } from '../../utils/chartBuckets';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const HEIGHT = 170;
const PAD_Y = 14;

type Props = { points: SeriesPoint[]; color?: string };

/** Smooth line chart that draws itself in whenever `points` changes. */
export default function LineChart({ points, color = colors.primary }: Props) {
  const reduce = useReducedMotion();
  const [width, setWidth] = useState(0);
  const progress = useSharedValue(0);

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
      {width > 0 && line ? (
        <Svg width={width} height={HEIGHT}>
          <Defs>
            <LinearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={color} stopOpacity={0.28} />
              <Stop offset="1" stopColor={color} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <AnimatedPath d={area} fill="url(#fill)" animatedProps={areaProps} />
          <AnimatedPath
            d={line}
            fill="none"
            stroke={color}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            animatedProps={lineProps}
          />
        </Svg>
      ) : (
        <View style={{ height: HEIGHT }} />
      )}
      <View style={styles.axis} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text style={styles.axisText}>{first}</Text>
        <Text style={styles.axisText}>{points.length > 2 ? mid : ''}</Text>
        <Text style={styles.axisText}>{last}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%' },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  axisText: { fontSize: 11, color: colors.textSecondary },
});
