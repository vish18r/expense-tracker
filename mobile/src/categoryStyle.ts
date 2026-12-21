// Category colours and icons. Hex values are allowed only here and in src/theme.ts.
import { categoryGlyphName, type GlyphName } from './categoryIcons';
import { lightPalette as colors } from './theme';

export type CategoryStyle = {
  icon: GlyphName;
  /** Circle fill, bar fill and glyph colour on white. */
  color: string;
  /** Glyph colour to use when the circle is filled with `color` (white, or black on light colours). */
  onColor: string;
};

/** Default colours by keyword. The first matching rule wins, so specific rules come first. */
export const RULES: [RegExp, string][] = [
  [/\b(groceries|grocery|market|markets|vegetables?|kirana|sabzi|mart|supermarket|dairy|provisions?|ration)\b/, '#16A34A'], // Groceries / Market
  [/\b(food|restaurants?|dining|snacks?|tea|coffee|chai|cafe|drinks?|beverages?|lunch|dinner|breakfast|meals?|pizza|burgers?|desserts?|ice ?creams?|canteen|bakery|momos?)\b/, '#F97316'], // Food & Dining
  [/\b(shopping|clothes|clothing|shirts?|footwear|electronics|shop|shops|stores?)\b/, '#EC4899'], // Shopping
  [/\b(rent|house|home|maid|society|maintenance|furniture|repairs?)\b/, '#6366F1'], // Home / Rent
  [/\b(health|hospitals?|doctors?|medicines?|medical|pharmacy|clinic|chemist)\b/, '#EF4444'], // Health / Medicine
  [/\b(petrol|fuel|diesel|parking|cars?|cabs?|taxis?|uber|ola|rickshaw|autos?|transport|bus|buses|metro|trains?|railway|tram)\b/, '#0EA5E9'], // Transport / Fuel
  [/\b(bills?|electric|electricity|bijli|power|utilit(y|ies)|water|gas)\b/, '#EAB308'], // Bills / Utilities
  [/\b(recharge|mobile|phone|sim|internet|broadband|wifi|subscriptions?)\b/, '#06B6D4'], // Recharge / Mobile / Internet
  [/\b(school|college|fees?|tuition|courses?|books?|stationery)\b/, '#8B5CF6'], // Education
  [/\b(entertainment|movies?|cinema|films?|theatre|theater|games?|gaming|music|concerts?|sports?|gym|fitness)\b/, '#F43F5E'], // Entertainment
  [/\b(travel|flights?|airfare|airline|hotels?|trips?|tours?)\b/, '#14B8A6'], // Travel
  [/\b(gifts?|presents?|donations?|festival)\b/, '#D946EF'], // Gifts
  [/\b(salon|barber|haircuts?|parlou?r|spa|grooming|personal care)\b/, '#F472B6'], // Personal care
  [/\b(insurance|premiums?|policy)\b/, '#64748B'], // Insurance
  [/\b(emi|loans?|interest|credit card|bank charges?)\b/, '#B45309'], // EMI / Loan
  [/\b(invest|investments?|mutual funds?|sip|dividends?|stock market)\b/, '#2563EB'], // Investment (before Business, so "stock investment" is an investment)
  [/\b(business|sales|stocks?)\b/, '#0F766E'], // Shop / Business / Stock
  [/\b(salary|salaries|wages?|payroll)\b/, '#16A34A'], // Salary
  [/\b(freelance|commission|bonus|side hustle)\b/, '#059669'], // Freelance / Other income
];

export const OTHER_COLOR = '#94A3B8';

/** Colours for names that match no rule. A name always gets the same one. */
export const UNKNOWN_PALETTE = ['#F97316', '#16A34A', '#EC4899', '#6366F1', '#EF4444', '#0EA5E9', '#EAB308', '#06B6D4', '#8B5CF6', '#F43F5E', '#14B8A6', '#D946EF', '#F472B6', '#64748B', '#B45309', '#0F766E', '#2563EB', '#059669'];

function hashName(name: string): number {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return h;
}

/** Fill colour for a category name. */
export function categoryFill(name: string): string {
  const key = name.trim().toLowerCase();
  if (key === 'other') return OTHER_COLOR;
  for (const [pattern, color] of RULES) {
    if (pattern.test(key)) return color;
  }
  return UNKNOWN_PALETTE[hashName(key) % UNKNOWN_PALETTE.length];
}

function channel(hex: string, offset: number): number {
  const c = parseInt(hex.slice(offset, offset + 2), 16) / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function luminance(hex: string): number {
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

/** White or near-black, whichever has more contrast on the fill. */
export function onColorFor(fill: string): string {
  const L = luminance(fill);
  const withWhite = 1.05 / (L + 0.05);
  const withBlack = (L + 0.05) / (luminance(colors.textPrimary) + 0.05);
  return withWhite >= withBlack ? colors.white : colors.textPrimary;
}

/** Icon and colours for a category. A picked icon wins; otherwise the icon is suggested from the name. */
export function categoryStyle(name: string, pickedIcon?: string | null): CategoryStyle {
  const color = categoryFill(name);
  return { icon: categoryGlyphName(name, pickedIcon), color, onColor: onColorFor(color) };
}
