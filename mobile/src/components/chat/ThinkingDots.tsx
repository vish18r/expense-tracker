import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useStyles } from '../../themeMode';
import type { Palette } from '../../theme';
import { CoinMark } from '../../ui/Logo';
import { AI_NAME } from '../../brand';

function Dot({ delay }: { delay: number }) {
  const reduce = useReducedMotion();
  const styles = useStyles(makeStyles);
  const o = useSharedValue(0.3);
  useEffect(() => {
    if (reduce) {
      o.value = 0.7;
      return;
    }
    o.value = withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: 400 }), withTiming(0.3, { duration: 400 })), -1));
  }, [delay, reduce, o]);
  const a = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[styles.dot, a]} />;
}

export default function ThinkingDots() {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.row} accessibilityLabel={`${AI_NAME} is typing`} accessibilityLiveRegion="polite">
      <CoinMark size={24} />
      <Text style={styles.text}>{`${AI_NAME} is typing`}</Text>
      <Dot delay={0} />
      <Dot delay={150} />
      <Dot delay={300} />
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8 },
  text: { color: colors.textSecondary, fontSize: 13 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary },
});
