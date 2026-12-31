import {scale as typeScale} from '../../typography';
import { AppText as Text } from '../../ui/AppText';
import { space } from '../../ui/designTokens';
import {DURATION as timings} from '../../motion';
import {cancelAnimation} from 'react-native-reanimated';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useAnimationsOn } from '../../ui/useMotionOn';
import { useStyles } from '../../themeMode';
import { fonts, type Palette } from '../../theme';
import { CoinMark } from '../../ui/Logo';
import { AI_NAME } from '../../brand';

function Dot({ delay }: { delay: number }) {
  const reduce = !useAnimationsOn();
  const styles = useStyles(makeStyles);
  const o = useSharedValue(0.3);
  useEffect(() => {
    if (reduce) {
      o.value = 0.7;
      return;
    }
    o.value = withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: timings.countUp }), withTiming(0.3, { duration: timings.countUp })), -1));
    return ()=>cancelAnimation(o);
  }, [delay, reduce, o]);
  const a = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[styles.dot, a]} />;
}

/** Typing indicator: the Ayra mark, a caption and three pulsing dots, shown inside a card-style pill. */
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
  row: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: space.xs, marginVertical: space.xs, paddingVertical: space.xs, paddingHorizontal: 12, borderRadius: 999, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder },
  text: { fontWeight: fonts.regular, color: colors.textSecondary, fontSize: typeScale.caption },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary },
});
