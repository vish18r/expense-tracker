import {navigationFonts} from './typography';
// Single source of truth for colours. Every screen reads colours through useTheme() (see themeMode.tsx),
// which returns one of the palettes below. Hex values are allowed only in this file and categoryStyle.ts.

/** The one-line switch between the two designs: 'emerald' (Palette A, default) or 'indigo' (Palette B). */
export const PALETTE_VARIANT: PaletteVariant = 'emerald';

export type PaletteVariant = 'emerald' | 'indigo';

type Accent = { primary: string; pressed: string; tint: string; strong: string; soft: string };

const ACCENTS: Record<PaletteVariant, { light: Accent; dark: Accent }> = {
  emerald: {
    light: { primary: '#076E60', pressed: '#086356', tint: '#E3F4F0', strong: '#BFE6DE', soft: '#5FB8AA' },
    dark: { primary: '#2DD4B6', pressed: '#7EE7D3', tint: '#113B37', strong: '#17524A', soft: '#5EEAD4' },
  },
  indigo: {
    light: { primary: '#4F46E5', pressed: '#4338CA', tint: '#EEF2FF', strong: '#C7D2FE', soft: '#9FAAFF' },
    dark: { primary: '#9FAAFF', pressed: '#A5B4FC', tint: '#1E1B4B', strong: '#312E81', soft: '#A5B4FC' },
  },
};

// Neutrals are shared by both palettes.
const LIGHT_NEUTRALS = {
  background: '#EFF7F5',
  surface: '#F7FBFA',
  card: '#FFFFFF',
  cardBorder: '#E6EAF0',
  border: '#E6EAF0',
  inputBackground: '#F6F8FB',
  ink: '#104D49',
  onInk: '#FFFFFF',
  onInkMuted: 'rgba(255,255,255,0.72)',
  textPrimary: '#0B1B2B',
  textSecondary: '#506174',
  disabled: '#9AA7B5',
  // Text-safe amounts (AA on white). The spec fills are kept for bars, dots and icons.
  income: '#067647',
  incomeFill: '#12B76A',
  incomePale: '#E7F8EF',
  expense: '#B72E36',
  expenseFill: '#F04438',
  expensePale: '#FEECEB',
  warning: '#F79009',
  success: '#067647',
  info: '#3B82F6',
  onButton: '#FFFFFF',
};

const DARK_NEUTRALS = {
  background: '#162B32',
  surface: '#1C353C',
  card: '#233E45',
  cardBorder: '#36565D',
  border: '#36565D',
  inputBackground: '#203A40',
  ink: '#195451',
  onInk: '#F2F6FA',
  onInkMuted: 'rgba(242,246,250,0.72)',
  textPrimary: '#F2F6FA',
  textSecondary: '#BBCDD7',
  disabled: '#3B4A5E',
  income: '#34D399',
  incomeFill: '#34D399',
  incomePale: '#0E2E24',
  expense: '#FF96A7',
  expenseFill: '#FF96A7',
  expensePale: '#3A1820',
  warning: '#FBBF24',
  success: '#34D399',
  info: '#60A5FA',
  onButton: '#10212C',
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
// Each row specifies dark canvas, dark card, hero, light accent, dark accent and light canvas.
export const COLOR_THEMES = [
  { id: 'original', name: 'Original Theme (Default)', colors: null },
  { id: 'deep-ocean', name: 'Deep Ocean', colors: ['#142938', '#213D50', '#124563', '#006589', '#66D4F5', '#ECF6FB'] },
  { id: 'midnight-lavender', name: 'Midnight Lavender', colors: ['#24213B', '#363252', '#443776', '#6550AF', '#C6B1FF', '#F4F1FB'] },
  { id: 'midnight-slate', name: 'Midnight Slate', colors: ['#1B283D', '#2B3B53', '#29466B', '#405F99', '#9CC4FF', '#EFF4FB'] },
  { id: 'nordic-steel', name: 'Nordic Steel', colors: ['#1C2B33', '#2B404A', '#315464', '#356079', '#93D3E8', '#EDF5F7'] },
  { id: 'smoky-lavender', name: 'Smoky Lavender', colors: ['#2B2537', '#3E354C', '#534065', '#70528B', '#D7B8F4', '#F6F2F8'] },
  { id: 'warm-mocha', name: 'Warm Mocha', colors: ['#302421', '#453630', '#613A2C', '#86482D', '#F4B78E', '#FAF3EC'] },
  { id: 'forest-olive', name: 'Forest & Olive', colors: ['#202C24', '#314133', '#385138', '#486529', '#B9DB85', '#F2F6EB'] },
  { id: 'burgundy-rose', name: 'Burgundy Rose', colors: ['#32202D', '#47303F', '#722943', '#9D3055', '#FFA6BF', '#FCF0F4'] },
  { id: 'royal-blue', name: 'Royal Blue', colors: ['#182847', '#273B60', '#193E8A', '#214EBF', '#92BCFF', '#EEF3FF'] },
  { id: 'forest-mist', name: 'Forest Mist', colors: ['#182D2B', '#27413D', '#175849', '#146858', '#7FDEC0', '#ECF7F2'] },
  { id: 'ocean-breeze', name: 'Ocean Breeze', colors: ['#162C38', '#244252', '#125268', '#006679', '#6ADBE6', '#EAF8FB'] },
  { id: 'royal-purple', name: 'Royal Purple', colors: ['#261F40', '#392F57', '#492488', '#6834B8', '#C3A3FF', '#F4EFFF'] },
  { id: 'midnight-pastel-purple', name: 'Midnight Black & Pastel Purple', colors: ['#22233A', '#343651', '#404077', '#594DB0', '#BFB9FF', '#F3F3FF'] },
  { id: 'lavender-white', name: 'Lavender White', colors: ['#28253C', '#3B3654', '#504078', '#7351AB', '#D2B6FF', '#F8F5FF'] },
  { id: 'titanium-silver', name: 'Titanium Silver', colors: ['#232B36', '#343F4E', '#354356', '#465973', '#BDCEE8', '#F1F4F8'] },
  { id: 'champagne-gold', name: 'Champagne Gold', colors: ['#302820', '#45392D', '#64461E', '#805615', '#F3CA80', '#FBF6EA'] },
  { id: 'arctic-white', name: 'Arctic White', colors: ['#1D2B3D', '#2C4056', '#274E73', '#34648D', '#A7D9FF', '#F3F8FC'] },
  { id: 'carbon-lime', name: 'Carbon & Lime', colors: ['#232C28', '#344039', '#394F29', '#47641C', '#B8E776', '#F5F9EB'] },
  { id: 'dusty-rose', name: 'Dusty Rose', colors: ['#31242D', '#46353F', '#6B3C51', '#914561', '#F8B2CB', '#FBF3F5'] },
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

// Reserve high saturation for the hero and actions. Fields, borders and tints
// inherit the hue in small amounts so they stay distinct from the canvas.
export function paletteFor(themeId: ColorThemeId | string, dark: boolean) {
  const theme = COLOR_THEMES.find(t => t.id === themeId);
  if (!theme?.colors) return makePalette(PALETTE_VARIANT, dark);
  const [night, panel, hero, dayAccent, nightAccent, day] = theme.colors;
  const base = dark ? DARK_NEUTRALS : LIGHT_NEUTRALS;
  const primary = dark ? nightAccent : dayAccent;
  const background = dark ? night : day;
  const card = dark ? panel : SHARED.white;
  const surface = mixHex(background, card, 0.48);
  const border = mixHex(card, primary, dark ? 0.24 : 0.21);
  const accent: Accent = {
    primary,
    pressed: mixHex(primary, dark ? SHARED.white : base.textPrimary, 0.26),
    tint: mixHex(dark ? night : card, primary, dark ? 0.13 : 0.09),
    strong: mixHex(dark ? night : card, primary, dark ? 0.23 : 0.17),
    soft: mixHex(primary, SHARED.white, 0.33),
  };
  return buildPalette(accent, {
    ...base, background, card, surface, border, cardBorder: border,
    ink: dark ? mixHex(hero, panel, 0.22) : hero,
    inputBackground: mixHex(background, primary, dark ? 0.06 : 0.04),
  }, dark);
}
