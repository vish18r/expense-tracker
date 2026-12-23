import {DURATION as timings} from '../motion';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { MOTION } from '../motion';
import { useTheme } from '../themeMode';
import { useAnimationsOn } from './useMotionOn';

/** Branded pull-to-refresh mark: a ring with a coin in the middle that spins while a refresh runs. */
export default function BrandRefresh({ visible }: { visible: boolean }) {
  const colors = useTheme();
  const on = useAnimationsOn();
  const show = useSharedValue(0);
  const spin = useSharedValue(0);
  useEffect(() => {
    show.value = withTiming(visible ? 1 : 0, { duration: MOTION.fast });
    if (visible && on) {
      spin.value = 0;
      spin.value = withRepeat(withTiming(360, { duration: timings.pulse, easing: Easing.linear }), -1, false);
    } else {
      cancelAnimation(spin);
      spin.value = 0;
    }
  }, [visible, on, show, spin]);
  const style = useAnimatedStyle(() => ({
    opacity: show.value,
    transform: [{ scale: 0.6 + 0.4 * show.value }, { rotate: `${spin.value}deg` }],
  }));
  return (
    <Animated.View pointerEvents="none" style={[styles.wrap, style]}>
      <View style={[styles.ring, { borderColor: colors.primaryPale, borderTopColor: colors.primary }]}>
        <View style={[styles.coin, { backgroundColor: colors.primary }]} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 8, left: 0, right: 0, alignItems: 'center', zIndex: 10 },
  ring: { width: 30, height: 30, borderRadius: 15, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  coin: { width: 8, height: 8, borderRadius: 4 },
});
