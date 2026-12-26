import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLOR_THEMES, MAIN_THEME_COUNT, darkPalette, isColorThemeId, lightPalette, paletteFor } from './theme';
import { DURATION, MOTION } from './motion';

// Reference tokens for the default emerald theme (restored original colours).
const EMERALD = {
  light: { background: '#FFFFFF', primary: '#0B7A6B', card: '#FFFFFF', textPrimary: '#0B1B2B', income: '#067647', expense: '#D92D20', surface: '#F6F8FB', border: '#E6EAF0' },
  dark: { background: '#0A111B', primary: '#2DD4B6', card: '#131D2D', textPrimary: '#F2F6FA', income: '#34D399', expense: '#FB7185', surface: '#101927', border: '#1F2B3F' },
} as const;

test('Original Theme uses the original light colours', () => {
  for (const [key, hex] of Object.entries(EMERALD.light)) {
    assert.equal((lightPalette as unknown as Record<string, string>)[key], hex, `light ${key}`);
  }
});

test('Original Theme uses the original dark colours', () => {
  for (const [key, hex] of Object.entries(EMERALD.dark)) {
    assert.equal((darkPalette as unknown as Record<string, string>)[key], hex, `dark ${key}`);
  }
});

test('paletteFor("original") resolves to the exact light and dark palettes', () => {
  assert.deepEqual(paletteFor('original', false), lightPalette);
  assert.deepEqual(paletteFor('original', true), darkPalette);
});

test('an unknown or missing theme id falls back to the Original Theme', () => {
  assert.deepEqual(paletteFor('no-such-theme', false), lightPalette);
  assert.deepEqual(paletteFor('', true), darkPalette);
});

test('registry has exactly 30 themes, Original first, with unique ids', () => {
  assert.equal(COLOR_THEMES.length, 30);
  assert.equal(COLOR_THEMES[0].id, 'original');
  assert.equal(new Set(COLOR_THEMES.map((t) => t.id)).size, 30);
});

test('main picker has Original plus 19 accents, extended IDs remain available', () => {
  assert.equal(MAIN_THEME_COUNT, 20);
  assert.equal(COLOR_THEMES.slice(0, MAIN_THEME_COUNT).length, 20);
  assert.equal(COLOR_THEMES[0].accent, null);
  for (const t of COLOR_THEMES.slice(1)) assert.match(t.accent!, /^#[0-9A-Fa-f]{6}$/);
});

test('isColorThemeId accepts registered ids and rejects others', () => {
  assert.equal(isColorThemeId('royal-purple'), true);
  assert.equal(isColorThemeId('original'), true);
  assert.equal(isColorThemeId('nope'), false);
  assert.equal(isColorThemeId(undefined), false);
});

test('every theme palette builds in light and dark mode with a text colour', () => {
  for (const t of COLOR_THEMES) {
    for (const dark of [false, true]) {
      const p = paletteFor(t.id, dark);
      assert.match(p.textPrimary, /^#[0-9A-Fa-f]{6}$/, `${t.id} ${dark ? 'dark' : 'light'} text`);
      assert.match(p.background, /^#[0-9A-Fa-f]{6}$/, `${t.id} ${dark ? 'dark' : 'light'} background`);
    }
  }
});

test('theme transition timings match the spec (350 ms switch, 200 ms selection, 200 ms chip)', () => {
  assert.equal(MOTION.slow, 350);
  assert.equal(DURATION.themeRing, 200);
  assert.equal(DURATION.chip, 200);
  assert.equal(DURATION.press, 150);
});
