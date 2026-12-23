import * as Haptics from 'expo-haptics';
import { useAnimationsOn } from './useMotionOn';

export { DURATION } from '../motion';

export const haptic = {
  light: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}),
  success: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
  warning: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}),
};

/** Returns 0 when the system "reduce motion" setting is on, otherwise the given duration. */
export function useMotionDuration(ms: number): number {
  const reduce = !useAnimationsOn();
  return reduce ? 0 : ms;
}
