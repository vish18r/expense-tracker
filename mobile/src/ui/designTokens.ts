/**
 * Design tokens for the MoneyLife redesign.
 * Spacing follows an 8-point grid. Text sizes come from `scale` in typography.ts (28 / 20 / 16 / 12).
 * Colours are NOT defined here: they come from the active theme so all 20 themes keep working.
 */
export const space = {
  xxs: 4,   // small spacing
  xs: 8,    // icon and text spacing
  sm: 16,   // component spacing
  md: 24,   // card padding (upper end of 16-24), section spacing (lower end of 24-32)
  lg: 32,   // section spacing
  xl: 40,   // large section spacing
  xxl: 48,  // large section spacing
} as const;

export const radius = {
  card: 20,
  control: 16,
  pill: 999,
} as const;

/** Glass surfaces: a translucent fill plus a soft border and shadow. Blur is avoided for performance. */
export const glass = {
  fillAlpha: 0.92,
  borderAlpha: 0.12,
  shadowOpacity: 0.12,
  shadowRadius: 12,
  shadowOffsetY: 4,
} as const;
