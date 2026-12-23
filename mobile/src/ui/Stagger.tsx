import { ReactNode } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { DURATION } from './motion';
import { useAnimationsOn } from './useMotionOn';

/** Fade + slide in; pass the item index so siblings enter 40 ms apart. */
export default function Stagger({ index = 0, children, style }: { index?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const on = useAnimationsOn();
  return (
    <Animated.View
      entering={on ? FadeInDown.duration(DURATION.enter).delay(Math.min(index,4) * DURATION.stagger).reduceMotion(ReduceMotion.System) : undefined}
      style={style}
    >
      {children}
    </Animated.View>
  );
}
