import { useEffect, useState } from 'react';
import { Text, TextProps } from 'react-native';
import { cancelAnimation, runOnJS, useAnimatedReaction, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { DURATION } from './motion';

type Props = TextProps & { value: number; format: (n: number) => string };

/** Counts from 0 (or the previous value) to `value` over 800 ms. */
export default function AnimatedNumber({ value, format, ...rest }: Props) {
  const reduce = useReducedMotion();
  const progress = useSharedValue(value);
  const [shown, setShown] = useState(reduce ? value : 0);

  useAnimatedReaction(
    () => progress.value,
    (v) => runOnJS(setShown)(v),
  );

  useEffect(() => {
    if (reduce) {
      progress.value = value;
      return;
    }
    progress.value = withTiming(value, { duration: DURATION.countUp });
    return () => cancelAnimation(progress);
  }, [value, reduce, progress]);

  return <Text {...rest}>{format(shown)}</Text>;
}
