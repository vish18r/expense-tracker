import { useEffect } from 'react';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, cancelAnimation } from 'react-native-reanimated';
import { useTheme } from '../themeMode';
import { DURATION } from '../motion';
import { useAnimationsOn } from './useMotionOn';

/**
 * Ring drawn over a selectable card. Fades in over 200 ms when `on` turns true.
 * With animations off (reduce-motion), it appears instantly.
 */
export default function SelectionRing({ on, radius }: { on: boolean; radius: number }) {
  const palette = useTheme();
  const animate = useAnimationsOn();
  const opacity = useSharedValue(on ? 1 : 0);

  useEffect(() => {
    cancelAnimation(opacity);
    if (!animate) {
      opacity.value = on ? 1 : 0;
      return;
    }
    opacity.value = withTiming(on ? 1 : 0, { duration: DURATION.themeRing });
  }, [on, animate, opacity]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          top: -2,
          right: -2,
          bottom: -2,
          left: -2,
          borderRadius: radius + 2,
          borderWidth: 2,
          borderColor: palette.primary,
        },
        style,
      ]}
    />
  );
}
