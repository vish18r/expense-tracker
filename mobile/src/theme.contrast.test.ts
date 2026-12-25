import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLOR_THEMES, paletteFor, designPalettes, type Palette } from './theme';
import { remoteIsNewer, resolveDark } from './themeChoice';

// WCAG 2.x relative luminance and contrast ratio for #RRGGBB colours.
function channel(hex: string, offset: number): number {
  const c = parseInt(hex.slice(offset, offset + 2), 16) / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
function luminance(hex: string): number {
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}
function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// Text and background pairs that must reach WCAG AA (4.5:1) in every palette, in both modes.
const TEXT_PAIRS: [keyof Palette, keyof Palette][] = [
  ['textPrimary', 'background'],
  ['textPrimary', 'card'],
  ['textPrimary', 'surface'],
  ['textSecondary', 'background'],
  ['textSecondary', 'card'],
  ['textSecondary', 'surface'],
  ['primary', 'background'],
  ['income', 'background'],
  ['expense', 'background'],
  ['onButton', 'primaryButton'],
  ['onInk', 'ink'],
  ['onAccent', 'accent'],
  ['primaryDark', 'primaryPale'],
];

for (const variant of ['emerald', 'indigo'] as const) {
  for (const mode of ['light', 'dark'] as const) {
    test(`${variant} ${mode}: text pairs pass WCAG AA (4.5:1)`, () => {
      const p = designPalettes[variant][mode];
      for (const [fg, bg] of TEXT_PAIRS) {
        const r = ratio(p[fg] as string, p[bg] as string);
        assert.ok(r >= 4.5, `${variant} ${mode}: ${fg} on ${bg} is ${r.toFixed(2)}:1`);
      }
    });
  }
}

test('dark palette is the dark one and light is not', () => {
  assert.equal(designPalettes.emerald.dark.isDark, true);
  assert.equal(designPalettes.emerald.light.isDark, false);
  assert.equal(designPalettes.emerald.dark.background, '#162B32');
});

test('System follows the phone; Light and Dark ignore it', () => {
  assert.equal(resolveDark('SYSTEM', 'dark'), true);
  assert.equal(resolveDark('SYSTEM', 'light'), false);
  assert.equal(resolveDark('SYSTEM', null), false);
  assert.equal(resolveDark('LIGHT', 'dark'), false);
  assert.equal(resolveDark('DARK', 'light'), true);
});

test('the newer theme choice wins when restoring from the server', () => {
  assert.equal(remoteIsNewer('2026-12-01T10:00:00Z', '2026-12-02T10:00:00Z'), true);
  assert.equal(remoteIsNewer('2026-12-02T10:00:00Z', '2026-12-01T10:00:00Z'), false);
  assert.equal(remoteIsNewer('1970-01-01T00:00:00Z', 'garbage'), false);
});

for (const theme of COLOR_THEMES) {
  for (const dark of [false, true]) {
    test(theme.id + (dark ? ' dark' : ' light') + ' readable surfaces and actions', () => {
      const p = paletteFor(theme.id, dark);
      assert.notEqual(p.background, p.card);
      assert.notEqual(p.inputBackground, p.card);
      if (dark) assert.ok(luminance(p.background) >= 0.016);
      const pairs: typeof TEXT_PAIRS = [...TEXT_PAIRS, ['onButton','primaryPressed']];
      for (const bg of ['card','surface','inputBackground','primaryTint'] as const) {
        for (const fg of ['textPrimary','textSecondary','primary','income','expense'] as const) pairs.push([fg,bg]);
      }
      for (const [fg,bg] of pairs) {
        const r = ratio(p[fg] as string,p[bg] as string);
        assert.ok(r >= 4.5, fg + ' on ' + bg + ' ' + r.toFixed(2));
      }
    });
  }
}
