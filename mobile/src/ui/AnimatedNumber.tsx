import { AppText as Text } from '../ui/AppText';
import { useEffect, useState } from 'react';
import { TextProps } from 'react-native';
import { cancelAnimation, runOnJS, useAnimatedReaction, useSharedValue, withTiming } from 'react-native-reanimated';
import { useAnimationsOn } from './useMotionOn';
import { DURATION } from './motion';

type Props = TextProps & { value: number; format: (n: number) => string };

/** Counts from 0 (or the previous value) to `value` over 800 ms. */
export default function AnimatedNumber({ value, format, ...rest }: Props) {
  const reduce = !useAnimationsOn();
  const progress = useSharedValue(reduce ? value : 0);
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
