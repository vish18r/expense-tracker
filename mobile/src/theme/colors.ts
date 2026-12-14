// One-color theme: blue + near-black dark surfaces. Income/expense keep green/red.
const t = {
  primary: '#1F7DBA', // active tab, accents, icons, chart fills
  // Fill behind white text (5.2:1). #1F7DBA with white is 4.47:1, just under WCAG AA.
  primaryButton: '#1B72AB',
  primaryDark: '#17608F', // pressed; also text on primaryPale (5.7:1)
  primaryPale: '#DCEEF9', // chip bg, selected, category circles
  headerGradientTop: '#2E8FCF',
  headerGradientBottom: '#FFFFFF',
  background: '#F7F8FA',
  card: '#FFFFFF',
  cardDark: '#1C1C1E',
  cardDarkSoft: '#2A2A2D',
  textPrimary: '#111418',
  textSecondary: '#6B7280',
  textOnDark: '#FFFFFF',
  textOnDarkMuted: '#A1A1AA',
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
  primaryLight: '#8FC3E6',
  primaryStrongTint: '#C3E0F3',
  overlay: 'rgba(0,0,0,0.5)',
  onPrimaryMuted: 'rgba(255,255,255,0.75)',
  onDarkFaint: 'rgba(255,255,255,0.16)',
};

export const colors = {
  ...t,

  // Legacy keys, mapped onto the tokens above so older screens keep working.
  navy: t.primaryButton,
  charcoal: t.textPrimary,
  helperGrey: t.textSecondary,
  slateBlue: t.primaryLight,
  red: t.expense,
  green: t.income,
  mutedGrey: t.textSecondary,
  screenBg: t.background,
  cardBg: t.card,
  onPrimary: t.white,
  incomeGreen: t.income,
  expenseRed: t.expense,
  ink: t.cardDark,
  inkSoft: t.cardDarkSoft,
  inkText: t.textOnDark,
  inkMuted: t.textOnDarkMuted,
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
