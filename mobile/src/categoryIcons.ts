import type { Ionicons } from '@expo/vector-icons';

export type GlyphName = keyof typeof Ionicons.glyphMap;

/** One monochrome icon per default category, matched by exact name. */
export const CATEGORY_GLYPHS: Record<string, GlyphName> = {
  Food: 'restaurant',
  Travel: 'car',
  Bills: 'receipt',
  Shopping: 'bag',
  Health: 'medkit',
  Entertainment: 'film',
  Salary: 'briefcase',
  Business: 'trending-up',
  Gift: 'gift',
  Other: 'card',
  'Groceries': 'cart',
  'Vegetables': 'leaf',
  'Dairy': 'nutrition',
  'Tea & coffee': 'cafe',
  'Snacks': 'fast-food',
  'Restaurant': 'restaurant',
  'Drinks': 'beer',
  'Fuel': 'car',
  'Public transport': 'bus',
  'Train': 'train',
  'Flights': 'airplane',
  'Hotel': 'bed',
  'Rent': 'home',
  'Electricity': 'flash',
  'Gas bill': 'flame',
  'Mobile recharge': 'phone-portrait',
  'Internet': 'wifi',
  'Subscriptions': 'tv',
  'Clothing': 'shirt',
  'Footwear': 'walk',
  'Salon': 'cut',
  'Personal care': 'sparkles',
  'Medicine': 'medkit',
  'Doctor': 'medical',
  'Insurance': 'shield-checkmark',
  'Gym': 'fitness',
  'Sports': 'football',
  'Movies': 'film',
  'Games': 'game-controller',
  'Music': 'musical-notes',
  'Books': 'book',
  'School fees': 'school',
  'Tuition': 'library',
  'Electronics': 'laptop',
  'Furniture': 'cube',
  'Home repair': 'hammer',
  'Pets': 'paw',
  'Donations': 'heart',
  'Bank charges': 'card',
  'Loan EMI': 'cash',
  'Investments': 'trending-up',
  'Freelance': 'laptop',
  'Interest': 'wallet',
  'Commission': 'ribbon',
  'Sales': 'storefront',
  'Bonus': 'trophy',
  'Dividend': 'stats-chart',
};

/**
 * Keyword rules for custom category names, checked in order; the first match wins. Each keyword matches
 * the start of a word, so "chai" matches "Chai stall" but not "Chaincode". Put specific rules first:
 * "water bill" must be a bill, not a drink.
 */
export const KEYWORD_RULES: [RegExp, GlyphName][] = [
  [/\b(electric|electricity|bijli|power|bills?|utilit(y|ies)|recharge|internet|broadband|wifi)\b/, 'flash'],
  [/\b(mobile|phone|sim)\b/, 'phone-portrait'],
  [/\b(rent|house|home|maid|society|maintenance)\b/, 'home'],
  [/\b(petrol|fuel|diesel|parking|cars?|cabs?|taxi|taxis|uber|ola|rickshaw|autos?)\b/, 'car'],
  [/\b(bus|buses|metro|train|trains|railway|tram)\b/, 'bus'],
  [/\b(flight|flights|airfare|airline|air ticket)\b/, 'airplane'],
  [/\b(market|markets|grocer|grocers|grocery|groceries|kirana|sabzi|vegetables?|mart|supermarket|mandi|ration|provisions?)\b/, 'cart'],
  [/\b(chai|tea|coffee|cafe|canteen|bakery)\b/, 'cafe'],
  [/\b(wine|liquor|bar|pub|beer|alcohol)\b/, 'wine'],
  [/\b(drinks?|juices?|soda|cold drinks?|beverages?|shakes?|lassi)\b/, 'beer'],
  [/\b(water|mineral)\b/, 'water'],
  [/\b(pizzas?)\b/, 'pizza'],
  [/\b(snacks?|burgers?|fast food|momos?|chinese|street food|samosa|chowmein)\b/, 'fast-food'],
  [/\b(ice ?creams?|dessert|desserts|sweets?)\b/, 'ice-cream'],
  [/\b(restaurants?|dhaba|hotels?|lunch|dinner|breakfast|meals?|food)\b/, 'restaurant'],
  [/\b(clothes|cloth|clothing|shirts?|tailor|laundry|dress|dresses)\b/, 'shirt'],
  [/\b(salon|barber|haircuts?|parlou?r|spa)\b/, 'cut'],
  [/\b(school|college|fees?|tuition|courses?|books?|stationery)\b/, 'school'],
  [/\b(pets?|dogs?|cats?|vet)\b/, 'paw'],
  [/\b(repairs?|plumber|electrician|carpenter|service|services)\b/, 'build'],
  [/\b(games?|gaming)\b/, 'game-controller'],
  [/\b(music|spotify|concerts?)\b/, 'musical-notes'],
  [/\b(gym|fitness|yoga)\b/, 'fitness'],
  [/\b(medicines?|pharmacy|chemist|doctors?|hospitals?|medical|clinic|health)\b/, 'medkit'],
  [/\b(movies?|cinema|films?|theatre|theater)\b/, 'film'],
  [/\b(gifts?|presents?|festival)\b/, 'gift'],
  [/\b(salary|salaries|wages?|payroll)\b/, 'briefcase'],
  [/\b(shops?|shopping|stores?|sales|business)\b/, 'storefront'],
  [/\b(loans?|emi|interest)\b/, 'cash'],
  [/\b(invest|investments?|stocks?|mutual fund|sip)\b/, 'trending-up'],
];

/** Icons the user can pick from when adding or renaming a category. */
export const CATEGORY_ICON_CHOICES: { glyph: GlyphName; label: string }[] = [
  { glyph: 'cart', label: 'Market' },
  { glyph: 'cafe', label: 'Tea / cafe' },
  { glyph: 'beer', label: 'Drink' },
  { glyph: 'water', label: 'Water' },
  { glyph: 'wine', label: 'Bar' },
  { glyph: 'restaurant', label: 'Food' },
  { glyph: 'fast-food', label: 'Snacks' },
  { glyph: 'pizza', label: 'Pizza' },
  { glyph: 'ice-cream', label: 'Dessert' },
  { glyph: 'car', label: 'Fuel / car' },
  { glyph: 'bus', label: 'Bus / train' },
  { glyph: 'airplane', label: 'Flight' },
  { glyph: 'home', label: 'Rent / home' },
  { glyph: 'flash', label: 'Electricity' },
  { glyph: 'phone-portrait', label: 'Mobile' },
  { glyph: 'wifi', label: 'Internet' },
  { glyph: 'shirt', label: 'Clothes' },
  { glyph: 'cut', label: 'Salon' },
  { glyph: 'school', label: 'School' },
  { glyph: 'paw', label: 'Pet' },
  { glyph: 'build', label: 'Repair' },
  { glyph: 'medkit', label: 'Medicine' },
  { glyph: 'film', label: 'Movies' },
  { glyph: 'game-controller', label: 'Games' },
  { glyph: 'fitness', label: 'Gym' },
  { glyph: 'gift', label: 'Gift' },
  { glyph: 'briefcase', label: 'Salary' },
  { glyph: 'storefront', label: 'Shop' },
  { glyph: 'cash', label: 'Loan' },
  { glyph: 'pricetag', label: 'Other' },
];

export const DEFAULT_GLYPH: GlyphName = 'pricetag';

export function isGlyphName(value: unknown): value is GlyphName {
  return typeof value === 'string' && CATEGORY_ICON_CHOICES.some((c) => c.glyph === value);
}

/** The icon a name gets when the user has not picked one. */
export function suggestCategoryIcon(name: string): GlyphName {
  const exact = CATEGORY_GLYPHS[name.trim()];
  if (exact) return exact;
  const lower = name.trim().toLowerCase();
  for (const [pattern, glyph] of KEYWORD_RULES) {
    if (pattern.test(lower)) return glyph;
  }
  return DEFAULT_GLYPH;
}

/** A valid picked icon wins; otherwise the suggestion from the name. */
export function categoryGlyphName(name: string, picked?: string | null): GlyphName {
  if (isGlyphName(picked)) return picked;
  return suggestCategoryIcon(name);
}
