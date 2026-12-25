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
export const COLOR_THEMES = [
  { id: 'original', name: 'Original Theme (Default)', colors: null },
  { id: 'deep-ocean', name: 'Deep Ocean', colors: ['#06141B', '#11212D', '#253745', '#4A5C6A', '#9BA8AB', '#CCD0CF'] },
  { id: 'midnight-lavender', name: 'Midnight Lavender', colors: ['#0D0B14', '#1E1829', '#352E46', '#6B5F84', '#B8AFCC', '#F4F2FA'] },
  { id: 'midnight-slate', name: 'Midnight Slate', colors: ['#111522', '#1E263B', '#303D59', '#536684', '#98A9C4', '#DCE3EF'] },
  { id: 'nordic-steel', name: 'Nordic Steel', colors: ['#191D23', '#57707A', '#7B919C', '#989DAA', '#C5BAC4', '#DEDCDC'] },
  { id: 'smoky-lavender', name: 'Smoky Lavender', colors: ['#17151C', '#292531', '#45404F', '#716879', '#AAA2B3', '#E2DDE7'] },
  { id: 'warm-mocha', name: 'Warm Mocha', colors: ['#211B1A', '#382A28', '#60433D', '#916B60', '#C1A094', '#E8D8CE'] },
  { id: 'forest-olive', name: 'Forest & Olive', colors: ['#17251F', '#344B3A', '#65745A', '#A6A078', '#D6C99A', '#F1EBDD'] },
  { id: 'burgundy-rose', name: 'Burgundy Rose', colors: ['#1D1015', '#421B29', '#702B40', '#A64C61', '#D28B96', '#F1DDE0'] },
  { id: 'royal-blue', name: 'Royal Blue', colors: ['#081F5C', '#334EAC', '#7096D1', '#D0E3FF', '#E7F1FF', '#F9FCFF'] },
  { id: 'forest-mist', name: 'Forest Mist', colors: ['#162A2C', '#686867', '#5E6C58', '#D5E3E2', '#F4EFE6', '#FEFCF6'] },
  { id: 'ocean-breeze', name: 'Ocean Breeze', colors: ['#323D42', '#38524C', '#3F778C', '#6587A1', '#8FA9B5', '#CBDCEB'] },
  { id: 'royal-purple', name: 'Royal Purple', colors: ['#0B0912', '#211633', '#4C1D95', '#7C3AED', '#A78BFA', '#EDE9FE'] },
  { id: 'midnight-pastel-purple', name: 'Midnight Black & Pastel Purple', colors: ['#09090B', '#1C1726', '#352B48', '#A78BFA', '#C4B5FD', '#F5F3FF'] },
  { id: 'lavender-white', name: 'Lavender White', colors: ['#171320', '#6D5B97', '#A78BFA', '#DDD6FE', '#EDE9FE', '#FFFFFF'] },
  { id: 'titanium-silver', name: 'Titanium Silver', colors: ['#11151B', '#222933', '#374151', '#94A3B8', '#D1D5DB', '#F8FAFC'] },
  { id: 'champagne-gold', name: 'Champagne Gold', colors: ['#14110D', '#292219', '#59472C', '#B99A61', '#E6CFA3', '#FFF5E4'] },
  { id: 'arctic-white', name: 'Arctic White', colors: ['#172033', '#475569', '#94A3B8', '#E2E8F0', '#F1F5F9', '#FFFFFF'] },
  { id: 'carbon-lime', name: 'Carbon & Lime', colors: ['#09090B', '#18181B', '#27272A', '#65A30D', '#BEF264', '#F7FEE7'] },
  { id: 'dusty-rose', name: 'Dusty Rose', colors: ['#3E3239', '#6B5560', '#9E8189', '#C7A9A3', '#E8D2C4', '#F7EFE7'] },
] as const;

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

function luminance(hex: string) {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** White or dark navy, whichever reads better on the given colour. */
function readableOn(bg: string) {
  return contrast('#FFFFFF', bg) >= contrast('#0B1B2B', bg) ? '#FFFFFF' : '#0B1B2B';
}

/** Text in the palette colour if it passes 4.5:1 on the background, otherwise black or white. */
function textOn(bg: string, preferred: string) {
  return contrast(preferred, bg) >= 4.5 ? preferred : readableOn(bg);
}

/** The palette for a colour theme in one mode. The Original Theme returns the existing palette unchanged. */
export function paletteFor(themeId: ColorThemeId | string, dark: boolean) {
  const theme = COLOR_THEMES.find((t) => t.id === themeId);
  if (!theme || !theme.colors) return makePalette(PALETTE_VARIANT, dark);
  const [c0, c1, c2, c3, c4, c5] = theme.colors;
  const base = dark ? DARK_NEUTRALS : LIGHT_NEUTRALS;
  const background = dark ? c0 : c5;
  const surface = dark ? c1 : c4;
  const border = dark ? c2 : c3;
  const accent = dark
    ? { primary: c4, pressed: c3, tint: c2, strong: c3, soft: c5 }
    : { primary: c1, pressed: c0, tint: c4, strong: c3, soft: c2 };
  const text = readableOn(background);
  // Light mode: cards and fields sit a step lighter than the background so dark text stays readable on them.
  const lightLift = mixHex(background, '#FFFFFF', 0.6);
  const neutrals: Neutrals = {
    ...base,
    background,
    surface,
    card: dark ? surface : lightLift,
    cardBorder: border,
    border,
    inputBackground: dark ? surface : lightLift,
    textPrimary: text,
    textSecondary: textOn(dark ? surface : background, dark ? c4 : c2),
    onButton: readableOn(accent.primary),
  };
  return buildPalette(accent, neutrals, dark);
}
