import {useAnimationsOn} from '../../ui/useMotionOn';
import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle,  useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useTheme } from '../../themeMode';

const DURATION_MS = 1500;

type PieceSpec = { angle: number; distance: number; size: number; color: string; spin: number; delay: number; round: boolean };

function Piece({ spec }: { spec: PieceSpec }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(spec.delay, withTiming(1, { duration: DURATION_MS - spec.delay, easing: Easing.out(Easing.quad) }));
  }, [p, spec.delay]);

  const style = useAnimatedStyle(() => {
    const t = p.value;
    return {
      opacity: t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3,
      transform: [
        { translateX: Math.cos(spec.angle) * spec.distance * t },
        { translateY: Math.sin(spec.angle) * spec.distance * t + 160 * t * t },
        { rotate: `${spec.spin * t}deg` },
      ],
    };
  });

  return (
    <Animated.View
      style={[
        styles.piece,
        { width: spec.size, height: spec.round ? spec.size : spec.size * 2.2, backgroundColor: spec.color, borderRadius: spec.round ? spec.size / 2 : 2 },
        style,
      ]}
    />
  );
}

/** A one-off burst of ~40 pieces from the centre of its parent, lasting 1.5 s. Renders nothing when reduce-motion is on. */
export default function Confetti({ count = 40 }: { count?: number }) {
  const colors = useTheme();
  const reduce = !useAnimationsOn();
  const pieces = useMemo<PieceSpec[]>(
    () => {
      const palette = [colors.primary, colors.incomeFill, colors.accent, colors.expenseFill, colors.primaryLight];
      return Array.from({ length: count }, (_, i) => ({
        angle: -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.6,
        distance: 90 + Math.random() * 150,
        size: 6 + Math.random() * 6,
        color: palette[i % palette.length],
        spin: (Math.random() - 0.5) * 900,
        delay: Math.random() * 120,
        round: i % 3 === 0,
      }));
    },
    [count, colors],
  );
  if (reduce) return null;
  return (
    <View pointerEvents="none" style={styles.layer} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {pieces.map((spec, i) => (
        <Piece key={i} spec={spec} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill as object, alignItems: 'center', justifyContent: 'center' },
  piece: { position: 'absolute' },
});
