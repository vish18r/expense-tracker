import Animated, { FadeInUp } from 'react-native-reanimated';
import type { ViewStyle } from 'react-native';
import { MOTION } from '../motion';
import { useAnimationsOn } from '../ui/useMotionOn';

type Props = {
  children: React.ReactNode;
  style?: ViewStyle;
  delay?: number;
};

/** Fades and slides its children up on mount — used for a polished screen entrance. */
export default function FadeSlideIn({ children, style, delay = 0 }: Props) {
  const on=useAnimationsOn();
  return <Animated.View style={style} entering={on?FadeInUp.duration(MOTION.base).delay(Math.min(delay,180)):undefined}>
    {children}
  </Animated.View>;
}
