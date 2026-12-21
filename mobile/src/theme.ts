// Single source of truth for colours. Every screen reads colours through useTheme() (see themeMode.tsx),
// which returns one of the palettes below. Hex values are allowed only in this file and categoryStyle.ts.

/** The one-line switch between the two designs: 'emerald' (Palette A, default) or 'indigo' (Palette B). */
export const PALETTE_VARIANT: PaletteVariant = 'emerald';

export type PaletteVariant = 'emerald' | 'indigo';

type Accent = { primary: string; pressed: string; tint: string; strong: string; soft: string };

const ACCENTS: Record<PaletteVariant, { light: Accent; dark: Accent }> = {
  emerald: {
    light: { primary: '#0B7A6B', pressed: '#086356', tint: '#E3F4F0', strong: '#BFE6DE', soft: '#5FB8AA' },
    dark: { primary: '#2DD4B6', pressed: '#7EE7D3', tint: '#113B37', strong: '#17524A', soft: '#5EEAD4' },
  },
  indigo: {
    light: { primary: '#4F46E5', pressed: '#4338CA', tint: '#EEF2FF', strong: '#C7D2FE', soft: '#818CF8' },
    dark: { primary: '#818CF8', pressed: '#A5B4FC', tint: '#1E1B4B', strong: '#312E81', soft: '#A5B4FC' },
  },
};

// Neutrals are shared by both palettes.
const LIGHT_NEUTRALS = {
  background: '#FFFFFF',
  surface: '#F6F8FB',
  card: '#FFFFFF',
  cardBorder: '#E6EAF0',
  border: '#E6EAF0',
  inputBackground: '#F6F8FB',
  ink: '#0B1B2B',
  onInk: '#FFFFFF',
  onInkMuted: 'rgba(255,255,255,0.72)',
  textPrimary: '#0B1B2B',
  textSecondary: '#5B6B7C',
  disabled: '#9AA7B5',
  // Text-safe amounts (AA on white). The spec fills are kept for bars, dots and icons.
  income: '#067647',
  incomeFill: '#12B76A',
  incomePale: '#E7F8EF',
  expense: '#D92D20',
  expenseFill: '#F04438',
  expensePale: '#FEECEB',
  warning: '#F79009',
  success: '#067647',
  info: '#3B82F6',
  onButton: '#FFFFFF',
};

const DARK_NEUTRALS = {
  background: '#0A111B',
  surface: '#101927',
  card: '#131D2D',
  cardBorder: '#1F2B3F',
  border: '#1F2B3F',
  inputBackground: '#101927',
  ink: '#15293D',
  onInk: '#F2F6FA',
  onInkMuted: 'rgba(242,246,250,0.72)',
  textPrimary: '#F2F6FA',
  textSecondary: '#9FB0C3',
  disabled: '#3B4A5E',
  income: '#34D399',
  incomeFill: '#34D399',
  incomePale: '#0E2E24',
  expense: '#FB7185',
  expenseFill: '#FB7185',
  expensePale: '#3A1820',
  warning: '#FBBF24',
  success: '#34D399',
  info: '#60A5FA',
  onButton: '#0A111B',
};

// Shared across both modes and both palettes.
const SHARED = {
  accent: '#F5A524',
  onAccent: '#0B1B2B',
  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(0,0,0,0.5)',
  onPrimaryMuted: 'rgba(255,255,255,0.75)',
  onDarkFaint: 'rgba(255,255,255,0.16)',
  cameraBackground: '#000000',
  cameraPanel: '#1C1C1E',
  cameraText: '#FFFFFF',
  cameraMuted: 'rgba(255,255,255,0.7)',
};

/** Builds one palette. Every palette has the same token names; only the values differ. */
export function makePalette(variant: PaletteVariant, dark: boolean) {
  const accent = ACCENTS[variant][dark ? 'dark' : 'light'];
  const n = dark ? DARK_NEUTRALS : LIGHT_NEUTRALS;
  const t = {
    ...SHARED,
    ...n,
    primary: accent.primary,
    primaryButton: accent.primary,
    primaryPressed: accent.pressed,
    primaryTint: accent.tint,
    primaryStrongTint: accent.strong,
    primaryLight: accent.soft,
    primaryDark: accent.pressed,
    primaryPale: accent.tint,
    isDark: dark,
  };
  return {
    ...t,
    // Text drawn on a solid primary button.
    onPrimary: t.onButton,
    // Legacy names, so older code keeps working.
    navy: t.primaryButton,
    charcoal: t.textPrimary,
    helperGrey: t.textSecondary,
    mutedGrey: t.textSecondary,
    slateBlue: t.primaryLight,
    red: t.expense,
    green: t.income,
    incomeGreen: t.income,
    expenseRed: t.expense,
    screenBg: t.background,
    cardBg: t.card,
    trackBg: t.primaryPale,
    tint: t.primaryPale,
    tintStrong: t.primaryStrongTint,
    inkMuted: t.onInkMuted,
  };
}

export type Palette = ReturnType<typeof makePalette>;

/** Active palettes (the variant set by PALETTE_VARIANT). Screens never import these directly; they use useTheme(). */
export const lightPalette = makePalette(PALETTE_VARIANT, false);
export const darkPalette = makePalette(PALETTE_VARIANT, true);

/** Every palette, for the hidden design preview and the contrast tests. */
export const designPalettes = {
  emerald: { light: makePalette('emerald', false), dark: makePalette('emerald', true) },
  indigo: { light: makePalette('indigo', false), dark: makePalette('indigo', true) },
};

/** Light palette, for code that runs outside React (for example the boot splash). Screens must use useTheme(). */
export const colors = lightPalette;

export const fonts = {
  regular: 'Poppins_400Regular',
  medium: 'Poppins_500Medium',
  semiBold: 'Poppins_600SemiBold',
  bold: 'Poppins_700Bold',
};

/** Navigation theme for a palette: background and card follow the mode, so screens never flash the wrong colour. */
export function navigationThemeFor(p: Palette) {
  return {
    dark: p.isDark,
    colors: {
      primary: p.primaryButton,
      background: p.background,
      card: p.background,
      text: p.textPrimary,
      border: p.border,
      notification: p.expense,
    },
    fonts: {
      regular: { fontFamily: fonts.regular, fontWeight: '400' as const },
      medium: { fontFamily: fonts.medium, fontWeight: '500' as const },
      bold: { fontFamily: fonts.bold, fontWeight: '700' as const },
      heavy: { fontFamily: fonts.bold, fontWeight: '800' as const },
    },
  };
}

export const navigationTheme = navigationThemeFor(lightPalette);

export const collectionColors = ['#13865B', '#7743BD', '#3675D3', '#098994', '#BD641B', '#5265B8', '#BE4384', '#697688', '#008CC7'];
