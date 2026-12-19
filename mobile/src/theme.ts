// Single source of truth for colours. Every screen takes its colours from here.
// The app is white-only: background #FFFFFF everywhere, dark text, blue accents.
// The only hex values allowed outside this file are in categoryStyle.ts (category colours).

const t = {
  primary: '#1F7DBA', // active tab, accents, icons, chart fills
  // Fill behind white text (5.2:1). #1F7DBA with white is 4.47:1, just under WCAG AA.
  primaryButton: '#1B72AB',
  primaryDark: '#17608F', // pressed; also text on primaryPale (5.7:1)
  primaryPale: '#DCEEF9', // chip bg, selected, icon circles
  primaryLight: '#8FC3E6',
  primaryStrongTint: '#C3E0F3',
  background: '#FFFFFF',
  card: '#F3F4F6',
  textPrimary: '#000000',
  textSecondary: '#374151',
  border: '#E5E7EB',
  inputBackground: '#F3F4F6',
  income: '#1FA55B',
  incomePale: '#E6F6EE',
  expense: '#E0474C',
  expensePale: '#FDECEC',
  warning: '#F5A524',
  success: '#1FA55B',
  disabled: '#9CC4E0',
  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(0,0,0,0.5)',
  onPrimaryMuted: 'rgba(255,255,255,0.75)',
  onDarkFaint: 'rgba(255,255,255,0.16)',
  // Receipt camera only: the viewfinder is dark so the preview is visible. Nothing else is dark.
  cameraBackground: '#000000',
  cameraPanel: '#1C1C1E',
  cameraText: '#FFFFFF',
  cameraMuted: 'rgba(255,255,255,0.7)',
};

export const colors = {
  ...t,

  // Names used by older screens, mapped onto the tokens above.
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
  onPrimary: t.white,
  trackBg: t.primaryPale,
  tint: t.primaryPale,
  tintStrong: t.primaryStrongTint,
};

export const fonts = {
  regular: 'Poppins_400Regular',
  medium: 'Poppins_500Medium',
  semiBold: 'Poppins_600SemiBold',
  bold: 'Poppins_700Bold',
};

/** Navigation theme: background and card are white so screens never flash grey or blue. */
export const navigationTheme = {
  dark: false,
  colors: {
    primary: t.primaryButton,
    background: t.background,
    card: t.background,
    text: t.textPrimary,
    border: t.border,
    notification: t.expense,
  },
  fonts: {
    regular: { fontFamily: fonts.regular, fontWeight: '400' as const },
    medium: { fontFamily: fonts.medium, fontWeight: '500' as const },
    bold: { fontFamily: fonts.bold, fontWeight: '700' as const },
    heavy: { fontFamily: fonts.bold, fontWeight: '800' as const },
  },
};
