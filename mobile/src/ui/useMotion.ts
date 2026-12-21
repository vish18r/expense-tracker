import { useEffect } from 'react';
import { Easing, useAnimatedStyle, useSharedValue, withSequence, withTiming, withDelay } from 'react-native-reanimated';
import { useAnimationsOn } from './useMotionOn';
import { EASING, MOTION } from '../motion';

export const standardEasing = Easing.bezier(...EASING.standard);

/** Horizontal shake for a field with an error. Does nothing when reduce motion is on. */
export function useShake(trigger: unknown) {
  const reduce = !useAnimationsOn();
  const x = useSharedValue(0);
  useEffect(() => {
    if (!trigger || reduce) return;
    const step = MOTION.fast / 3;
    x.value = withSequence(
      withTiming(-6, { duration: step, easing: standardEasing }),
      withTiming(6, { duration: step, easing: standardEasing }),
      withTiming(-4, { duration: step, easing: standardEasing }),
      withTiming(0, { duration: step, easing: standardEasing }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trigger, reduce]);
  return useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
}

/** Brief tint behind a newly added row that fades out. Shown only when `active`, never with reduce motion. */
export function useHighlightFade(active: boolean) {
  const reduce = !useAnimationsOn();
  const o = useSharedValue(active && !reduce ? 1 : 0);
  useEffect(() => {
    if (!active || reduce) return;
    o.value = withDelay(MOTION.base, withTiming(0, { duration: MOTION.slow, easing: standardEasing }));
  }, [active, reduce, o]);
  return useAnimatedStyle(() => ({ opacity: o.value }));
}
