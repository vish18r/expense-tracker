import {DURATION as timings} from '../motion';
import {cancelAnimation} from 'react-native-reanimated';
import { useEffect } from 'react';
import { DimensionValue, StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useAnimationsOn } from './useMotionOn';
import { useTheme } from '../themeMode';

export default function Skeleton({ width = '100%', height = 16, radius = 8, style }: {
  width?: DimensionValue; height?: number; radius?: number; style?: StyleProp<ViewStyle>;
}) {
  const colors = useTheme();
  const reduce = !useAnimationsOn();
  const o = useSharedValue(0.4);
  useEffect(() => {
    if (!reduce) o.value = withRepeat(withTiming(1, { duration: timings.pulse }), -1, true);
    return ()=>cancelAnimation(o);
  }, [reduce, o]);
  const a = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View accessibilityElementsHidden style={[{ width, height, borderRadius: radius, backgroundColor: colors.primaryPale }, a, style]} />;
}
