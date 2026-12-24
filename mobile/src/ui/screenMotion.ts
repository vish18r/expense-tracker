import { createContext, useContext, useRef } from 'react';
import { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { DURATION } from '../motion';
import { useAnimationsOn } from './useMotionOn';

/** Shared by one screen: when it opened, and the next entrance order to hand out. */
export type ScreenMotionValue = { start: number; next: { current: number } };
export const ScreenMotion = createContext<ScreenMotionValue | null>(null);

// Cards and rows only animate while the screen is opening. Rows that mount later
// (scrolling, refreshing, paging) appear without motion so lists never flicker.
const OPENING_WINDOW_MS = 700;
const MAX_STEPS = 6;

/**
 * Entrance animation for a card or row: fades and slides in, delayed by its order of
 * appearance on the screen. Returns undefined outside a Screen, after the opening
 * window, or when animations are off.
 */
export function useEntrance() {
  const screen = useContext(ScreenMotion);
  const on = useAnimationsOn();
  const order = useRef<number | null>(null);
  if (order.current === null && screen) order.current = screen.next.current++;
  if (!on || !screen || order.current === null) return undefined;
  if (Date.now() - screen.start > OPENING_WINDOW_MS) return undefined;
  return FadeInDown.duration(DURATION.enter)
    .delay(Math.min(order.current, MAX_STEPS) * DURATION.stagger)
    .reduceMotion(ReduceMotion.System);
}
