// Shared motion timing. Pure (no React Native imports) so it can be unit-tested with node:test.

/** Every animation in the app uses one of these durations (180–350 ms). */
export const MOTION = { fast: 180, base: 250, slow: 350 } as const;

/** Cubic-bezier control points shared by all animations. */
export const EASING = {
  standard: [0.2, 0, 0, 1],
  enter: [0, 0, 0.2, 1],
  exit: [0.4, 0, 1, 1],
} as const;

/** Keeps a requested duration inside the 180–350 ms range; reduce-motion turns animation off (0 ms). */
export function motionDuration(ms: number, reduceMotion: boolean): number {
  if (reduceMotion) return 0;
  return Math.min(MOTION.slow, Math.max(MOTION.fast, ms));
}

/** Spring presets for interactive motion (press, sheet snap, tab indicator). Plain numbers, so this file stays pure. */
export const SPRING = {
  snappy: { damping: 22, stiffness: 320, mass: 0.8 },
  gentle: { damping: 20, stiffness: 140, mass: 1 },
  bouncy: { damping: 11, stiffness: 200, mass: 1 },
} as const;

/** Animations run only when the phone's reduce-motion setting is off AND the app's "Reduce animations" switch is off. */
export function animationsEnabled(osReduceMotion: boolean, appReduceAnimations: boolean): boolean {
  return !osReduceMotion && !appReduceAnimations;
}

export const DURATION = { screen: MOTION.base, quick:MOTION.fast, enter:MOTION.slow, pulse:450, countUp: 400, splash: 450, stagger: 40, themeRing: 200, chip: 200, press: 150, field: 180 } as const;
