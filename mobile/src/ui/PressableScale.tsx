import { ReactNode } from 'react';
import { Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { SPRING } from '../motion';
import { useAnimationsOn } from './useMotionOn';

type Props = Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children?: ReactNode };

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Pressable that scales to 0.97 while pressed. Minimum touch target is the caller's responsibility (44px). */
export default function PressableScale({ style, children, onPressIn, onPressOut, ...rest }: Props) {
  const scale = useSharedValue(1);
  const on = useAnimationsOn();
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => {
        if (on) scale.value = withSpring(0.97, SPRING.snappy);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        if (on) scale.value = withSpring(1, SPRING.snappy);
        onPressOut?.(e);
      }}
      style={[style, animated]}
    >
      {children}
    </AnimatedPressable>
  );
}
