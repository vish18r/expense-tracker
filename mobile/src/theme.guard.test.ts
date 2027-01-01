import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { navigationThemeFor, COLOR_THEMES, paletteFor } from './theme';

// Colours live in one place. Any other file that writes a hex colour or rgb() value, or draws a
// gradient, makes the white theme drift again, so this test fails the build when it happens.
const SRC = join(process.cwd(), 'src');
const ALLOWED = new Set([join('src', 'theme.ts'), join('src', 'categoryStyle.ts')]);
const HEX = /#[0-9a-fA-F]{3,8}\b/;
const RGB = /rgba?\(/;
const GRADIENT = /LinearGradient|RadialGradient/;

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(ts|tsx)$/.test(name) && !name.endsWith('.test.ts')) out.push(full);
  }
  return out;
}

test('no hex or rgb colour outside theme.ts and categoryStyle.ts', () => {
  const offenders: string[] = [];
  for (const file of sourceFiles(SRC)) {
    const rel = relative(process.cwd(), file);
    if (ALLOWED.has(rel)) continue;
    readFileSync(file, 'utf8')
      .split('\n')
      .forEach((line, i) => {
        if (HEX.test(line) || RGB.test(line)) offenders.push(`${rel}:${i + 1}: ${line.trim()}`);
      });
  }
  assert.deepEqual(offenders, [], `Hard-coded colours found, use src/theme.ts tokens instead:\n${offenders.join('\n')}`);
});

test('no gradients anywhere in the app', () => {
  const offenders: string[] = [];
  for (const file of sourceFiles(SRC)) {
    const rel = relative(process.cwd(), file);
    readFileSync(file, 'utf8')
      .split('\n')
      .forEach((line, i) => {
        if (GRADIENT.test(line)) offenders.push(`${rel}:${i + 1}`);
      });
  }
  assert.deepEqual(offenders, [], `Gradients found:\n${offenders.join('\n')}`);
});

test('navigation follows the selected screen background across all modes', () => {
  for (const theme of COLOR_THEMES) {
    for (const dark of [false, true]) {
      const palette = paletteFor(theme.id, dark);
      const navigation = navigationThemeFor(palette);
      const pastel=['lavender-white','titanium-silver','champagne-gold','arctic-white','sky-blue'].includes(theme.id);
      assert.equal(navigation.dark, theme.id === 'original' ? dark : !pastel);
      assert.equal(navigation.colors.background, palette.background);
      assert.equal(navigation.colors.card, palette.background);
    }
  }
});
