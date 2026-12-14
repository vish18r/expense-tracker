import type { Ionicons } from '@expo/vector-icons';

type GlyphName = keyof typeof Ionicons.glyphMap;

/** One monochrome icon per default category; custom categories fall back to a card icon. */
const CATEGORY_GLYPHS: Record<string, GlyphName> = {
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
};

export function categoryGlyphName(name: string): GlyphName {
  return CATEGORY_GLYPHS[name] ?? 'card';
}
