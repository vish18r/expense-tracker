// Single source of truth for colours. Every screen reads colours through useTheme() (see themeMode.tsx),
// which returns one of the two palettes below. Hex values are allowed only in this file and categoryStyle.ts.

export type Palette = ReturnType<typeof buildPalette>;

function buildPalette(t: {
  primary: string;
  primaryButton: string;
  primaryDark: string;
  primaryPale: string;
  primaryLight: string;
  primaryStrongTint: string;
  background: string;
  card: string;
  cardBorder: string;
  textPrimary: string;
  textSecondary: string;
  border: string;
  inputBackground: string;
  income: string;
  incomePale: string;
  expense: string;
  expensePale: string;
  warning: string;
  success: string;
  disabled: string;
  white: string;
  black: string;
  onButton: string;
  overlay: string;
  onPrimaryMuted: string;
  onDarkFaint: string;
  cameraBackground: string;
  cameraPanel: string;
  cameraText: string;
  cameraMuted: string;
  isDark: boolean;
}) {
  return {
    ...t,
    // Text drawn on a solid blue button. White in light mode; near-black in dark mode, where the blue is light.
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
  };
}

export const lightPalette = buildPalette({
  primary: '#1F7DBA',
  primaryButton: '#1B72AB',
  primaryDark: '#17608F',
  primaryPale: '#DCEEF9',
  primaryLight: '#8FC3E6',
  primaryStrongTint: '#C3E0F3',
  background: '#FFFFFF',
  card: '#F3F4F6',
  cardBorder: '#E8EDF3',
  textPrimary: '#0F172A',
  textSecondary: '#374151',
  border: '#E5E7EB',
  inputBackground: '#F3F4F6',
  income: '#15803D',
  incomePale: '#E6F6EE',
  expense: '#B91C1C',
  expensePale: '#FDECEC',
  warning: '#F5A524',
  success: '#15803D',
  disabled: '#9CC4E0',
  white: '#FFFFFF',
  black: '#000000',
  onButton: '#FFFFFF',
  overlay: 'rgba(0,0,0,0.5)',
  onPrimaryMuted: 'rgba(255,255,255,0.75)',
  onDarkFaint: 'rgba(255,255,255,0.16)',
  cameraBackground: '#000000',
  cameraPanel: '#1C1C1E',
  cameraText: '#FFFFFF',
  cameraMuted: 'rgba(255,255,255,0.7)',
  isDark: false,
});

export const darkPalette = buildPalette({
  primary: '#3B9AE0',
  primaryButton: '#3B9AE0',
  primaryDark: '#7DB9EA',
  primaryPale: '#1E3A5F',
  primaryLight: '#5AAEEB',
  primaryStrongTint: '#24497A',
  background: '#0B1220',
  card: '#111A2B',
  cardBorder: '#1F2A3D',
  textPrimary: '#F1F5F9',
  textSecondary: '#94A3B8',
  border: '#1F2A3D',
  inputBackground: '#111A2B',
  income: '#34D399',
  incomePale: '#0F3B2C',
  expense: '#F87171',
  expensePale: '#451A1F',
  warning: '#FBBF24',
  success: '#34D399',
  disabled: '#334155',
  white: '#FFFFFF',
  black: '#000000',
  onButton: '#0B1220',
  overlay: 'rgba(0,0,0,0.6)',
  onPrimaryMuted: 'rgba(11,18,32,0.7)',
  onDarkFaint: 'rgba(255,255,255,0.12)',
  cameraBackground: '#000000',
  cameraPanel: '#1C1C1E',
  cameraText: '#FFFFFF',
  cameraMuted: 'rgba(255,255,255,0.7)',
  isDark: true,
});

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
