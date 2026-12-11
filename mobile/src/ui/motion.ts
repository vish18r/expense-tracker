import * as Haptics from 'expo-haptics';
import { useReducedMotion } from 'react-native-reanimated';

export const DURATION = { screen: 250, countUp: 800, splash: 1200, stagger: 60 } as const;

export const haptic = {
  light: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}),
  success: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
  warning: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}),
};

/** Returns 0 when the system "reduce motion" setting is on, otherwise the given duration. */
export function useMotionDuration(ms: number): number {
  const reduce = useReducedMotion();
  return reduce ? 0 : ms;
}
