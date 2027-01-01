import {navigationFonts} from './typography';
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
  expense: '#B42318',
  expenseFill: '#F04438',
  expensePale: '#FEECEB',
  warning: '#B54708',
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
  return buildPalette(ACCENTS[variant][dark ? 'dark' : 'light'], dark ? DARK_NEUTRALS : LIGHT_NEUTRALS, dark);
}

type Neutrals = typeof LIGHT_NEUTRALS;

function buildPalette(accent: Accent, n: Neutrals, dark: boolean) {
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
    blackTheme: false,
    onExpense: dark ? n.onButton : SHARED.white,
    disabledText: n.disabled,
    icon: accent.primary,
    selected: accent.primary,
    error: n.expense,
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

/** Preserve original fills. Accent themes use a neutral surface with an outlined edge. */
export function actionSurface(colors: Palette) {
  return colors.blackTheme
    ? {backgroundColor: colors.card, borderWidth: 1.5, borderColor: colors.primary}
    : {backgroundColor: colors.primaryButton};
}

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
  regular: '400', medium: '500', semiBold: '600', bold: '700',
} as const;

/** Navigation theme for a palette: background and card follow the mode, so screens never flash the wrong colour. */
export function navigationThemeFor(p: Palette,platform='android',loaded=true) {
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
    fonts: navigationFonts(platform,loaded),
  };
}

export const navigationTheme = navigationThemeFor(lightPalette);

export const collectionColors = ['#13865B', '#7743BD', '#3675D3', '#098994', '#BD641B', '#5265B8', '#BE4384', '#697688', '#008CC7'];

/** Colour themes. 'original' is the app's existing palette; the others change colours only. */
// Keep persisted IDs stable, including the extended theme set.
export const COLOR_THEMES = [
  { id: 'original', name: 'Original Theme (Default)', accent: null },
  { id: 'deep-ocean', name: 'Deep Ocean', accent: '#60A5FA' },
  { id: 'midnight-lavender', name: 'Midnight Lavender', accent: '#B7A1F6' },
  { id: 'midnight-slate', name: 'Midnight Slate', accent: '#818CF8' },
  { id: 'nordic-steel', name: 'Nordic Steel', accent: '#99B9CC' },
  { id: 'smoky-lavender', name: 'Smoky Lavender', accent: '#D1B3DC' },
  { id: 'warm-mocha', name: 'Warm Mocha', accent: '#FDBA74' },
  { id: 'forest-olive', name: 'Forest & Olive', accent: '#A9C78E' },
  { id: 'burgundy-rose', name: 'Burgundy Rose', accent: '#E699AF' },
  { id: 'royal-blue', name: 'Royal Blue', accent: '#88A9FF' },
  { id: 'forest-mist', name: 'Forest Mist', accent: '#34D399' },
  { id: 'ocean-breeze', name: 'Ocean Breeze', accent: '#73D4DE' },
  { id: 'royal-purple', name: 'Royal Purple', accent: '#A78BFA' },
  { id: 'midnight-pastel-purple', name: 'Midnight Black & Pastel Purple', accent: '#B8ACFA' },
  { id: 'lavender-white', name: 'Lavender White', accent: '#C4B5FD' },
  { id: 'titanium-silver', name: 'Titanium Silver', accent: '#D1D5DB' },
  { id: 'champagne-gold', name: 'Champagne Gold', accent: '#D4AF37' },
  { id: 'arctic-white', name: 'Arctic White', accent: '#C5DEFA' },
  { id: 'carbon-lime', name: 'Carbon & Lime', accent: '#C4D98D' },
  { id: 'dusty-rose', name: 'Dusty Rose', accent: '#F9A8D4' },
  { id: 'sage-garden', name: 'Sage Garden', accent: '#A1C9A6' },
  { id: 'coral-sunset', name: 'Coral Sunset', accent: '#F5A18B' },
  { id: 'sky-blue', name: 'Sky Blue', accent: '#8BD3FB' },
  { id: 'plum-velvet', name: 'Plum Velvet', accent: '#D99DE3' },
  { id: 'honey-amber', name: 'Honey Amber', accent: '#E5C76B' },
  { id: 'teal-lagoon', name: 'Teal Lagoon', accent: '#65CFC2' },
  { id: 'slate-mint', name: 'Slate Mint', accent: '#9CDCCF' },
  { id: 'crimson-night', name: 'Crimson Night', accent: '#F090A3' },
  { id: 'indigo-dusk', name: 'Indigo Dusk', accent: '#A4AEFF' },
  { id: 'olive-grove', name: 'Olive Grove', accent: '#BEC590' },
] as const;

export const MAIN_THEME_COUNT = 20;

export type ColorThemeId = (typeof COLOR_THEMES)[number]['id'];

export function isColorThemeId(value: unknown): value is ColorThemeId {
  return COLOR_THEMES.some((t) => t.id === value);
}

/** Mixes two #RRGGBB colours; t=0 gives a, t=1 gives b. */
function mixHex(a: string, b: string, t: number) {
  const part = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  const ch = (i: number) => Math.round(part(a, i) + (part(b, i) - part(a, i)) * t).toString(16).padStart(2, '0');
  return `#${ch(0)}${ch(1)}${ch(2)}`.toUpperCase();
}

const BLACK_SURFACES = {
  ...DARK_NEUTRALS,
  background: SHARED.black,
  card: '#121212',
  surface: '#1C1C1C',
  inputBackground: '#1C1C1C',
  ink: '#121212',
  onInk: SHARED.white,
  onInkMuted: '#B0B0B0',
  textPrimary: SHARED.white,
  textSecondary: '#B0B0B0',
  onButton: SHARED.black,
  disabled: '#484848',
};

function blackPalette(primary: string): Palette {
  const border = mixHex(BLACK_SURFACES.card, primary, 0.34);
  const accent = {
    primary, pressed: mixHex(primary, SHARED.white, 0.22),
    tint: BLACK_SURFACES.surface, strong: border, soft: primary,
  };
  return {
    ...buildPalette(accent, {...BLACK_SURFACES, border, cardBorder: border}, true),
    blackTheme: true,
    onExpense: SHARED.black,
    disabledText: BLACK_SURFACES.textSecondary,
    incomePale: BLACK_SURFACES.surface,
    expensePale: BLACK_SURFACES.surface,
    border: mixHex(BLACK_SURFACES.surface, primary, 0.66),
    onDarkFaint: BLACK_SURFACES.surface,
    accent: primary,
    onAccent: SHARED.black,
    onPrimaryMuted: SHARED.black,
  };
}

// Light-named themes get soft pastel surfaces with their accent colour. Text stays dark enough for AA.
const PASTEL_THEME_IDS = ['lavender-white', 'titanium-silver', 'champagne-gold', 'arctic-white', 'sky-blue'] as const;

function pastelPalette(accentHex: string): Palette {
  const accent = {
    primary: mixHex(accentHex, '#000000', 0.62), pressed: mixHex(accentHex, '#000000', 0.74),
    tint: mixHex(accentHex, '#FFFFFF', 0.86), strong: mixHex(accentHex, '#FFFFFF', 0.55), soft: mixHex(accentHex, '#FFFFFF', 0.3),
  };
  const neutrals = { ...LIGHT_NEUTRALS, surface: mixHex(accentHex, '#FFFFFF', 0.94), inputBackground: mixHex(accentHex, '#FFFFFF', 0.94),
    border: mixHex(accentHex, '#000000', 0.5), cardBorder: mixHex(accentHex, '#000000', 0.22) };
  return { ...buildPalette(accent, neutrals, false), blackTheme: false, disabledText: LIGHT_NEUTRALS.textSecondary };
}

// Stable objects keep memoised styles and the Appearance grid inexpensive.
const blackThemes = new Map<string, Palette>();
for (const theme of COLOR_THEMES) {
  if (theme.accent) blackThemes.set(theme.id, blackPalette(theme.accent));
}
const pastelThemes = new Map<string, Palette>();
for (const id of PASTEL_THEME_IDS) {
  const theme = COLOR_THEMES.find((t) => t.id === id);
  if (theme?.accent) pastelThemes.set(id, pastelPalette(theme.accent));
}

export function paletteFor(themeId: ColorThemeId | string, dark: boolean): Palette {
  return pastelThemes.get(themeId) ?? blackThemes.get(themeId) ?? (dark ? darkPalette : lightPalette);
}

/** Returns a palette hex colour at the given alpha as rgba (glass fills). Non-hex values are returned unchanged. */
export function withAlpha(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}
