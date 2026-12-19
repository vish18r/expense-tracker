// Shared motion timing. Pure (no React Native imports) so it can be unit-tested with node:test.

/** Every animation in the app uses one of these durations (150–350 ms). */
export const MOTION = { fast: 150, base: 250, slow: 350 } as const;

/** Cubic-bezier control points shared by all animations. */
export const EASING = {
  standard: [0.2, 0, 0, 1],
  enter: [0, 0, 0.2, 1],
  exit: [0.4, 0, 1, 1],
} as const;

/** Keeps a requested duration inside the 150–350 ms range; reduce-motion turns animation off (0 ms). */
export function motionDuration(ms: number, reduceMotion: boolean): number {
  if (reduceMotion) return 0;
  return Math.min(MOTION.slow, Math.max(MOTION.fast, ms));
}
