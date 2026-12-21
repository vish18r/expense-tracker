import { useReducedMotion } from 'react-native-reanimated';
import { animationsEnabled } from '../motion';
import { useReduceAnimationsPref } from '../motionPrefs';

/** True when animations should play: the phone's reduce-motion setting and the app's switch are both off. */
export function useAnimationsOn(): boolean {
  const osReduce = useReducedMotion();
  const appReduce = useReduceAnimationsPref();
  return animationsEnabled(!!osReduce, appReduce);
}
