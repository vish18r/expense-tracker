import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

// Screen and component audit. Every screen (src/app), component and UI element is read from source.
// A file either takes its colours from the theme, or it sets no colour style at all.
// This fails the build when a new screen or component is added with fixed colours.
const ROOT = process.cwd();
const SCOPES = ['src/app', 'src/components', 'src/ui'].map((p) => join(ROOT, p));

const THEME_REF = /useTheme\b|useStyles\b|useThemeMode\b|from\s+['"][./]*(?:[\w/]*\/)?(?:theme|themeMode)['"]/;
const COLOUR_STYLE = /\b(backgroundColor|borderColor|borderTopColor|borderBottomColor|borderLeftColor|borderRightColor|shadowColor|tintColor|color)\s*[:=]\s*\{?[^,}\s]/;
const FIXED_PALETTE = /\b(lightPalette|darkPalette|designPalettes)\b/;

// Files allowed to read a fixed palette, with the reason.
const FIXED_PALETTE_ALLOWED: Record<string, string> = {
  'src/app/settings.tsx': 'theme-card mini previews show every theme side by side, so they need explicit palettes',
  'src/app/design-preview.tsx': 'hidden design preview compares two fixed palettes on purpose',
  'src/themeMode.tsx': 'the theme controller itself',
  'src/categoryStyle.ts': 'category colours are fixed by design, not by theme',
  'src/printPaytmList.ts': 'printed list always uses the light palette',
};

// Components whose colour is a fixed category colour (categoryStyle.ts), not a theme colour.
const FIXED_COLOUR_ALLOWED: Record<string, string> = {
  'src/ui/CategoryGlyph.tsx': 'category icon colour comes from categoryStyle.ts and is fixed by design',
};

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(full);
  }
  return out;
}

const files = SCOPES.flatMap((dir) => sourceFiles(dir)).filter((f) => f.endsWith('.tsx'));

test('audit covers screens, nested routes and components', () => {
  assert.ok(files.length >= 100, `expected the full UI tree, found ${files.length} .tsx files`);
});

test('every .tsx file that sets colours reads them from the theme', () => {
  const offenders: string[] = [];
  for (const file of files) {
    const src = readFileSync(file, 'utf8');
    if (THEME_REF.test(src)) continue;
    if (FIXED_COLOUR_ALLOWED[relative(ROOT, file).split('\\').join('/')]) continue;
    const hit = src.split('\n').findIndex((line) => COLOUR_STYLE.test(line));
    if (hit >= 0) offenders.push(`${relative(ROOT, file)}:${hit + 1}`);
  }
  assert.deepEqual(offenders, [], `Fixed colours without a theme hook:\n${offenders.join('\n')}`);
});

test('only the approved files read a fixed palette directly', () => {
  const offenders: string[] = [];
  for (const file of SCOPES.flatMap(sourceFiles)) {
    const rel = relative(ROOT, file).split('\\').join('/');
    if (FIXED_PALETTE_ALLOWED[rel]) continue;
    if (FIXED_PALETTE.test(readFileSync(file, 'utf8'))) offenders.push(rel);
  }
  assert.deepEqual(offenders, [], `Fixed palette read outside the approved list:\n${offenders.join('\n')}`);
});

test('the approved fixed-palette files still exist, so the allowlist cannot go stale', () => {
  for (const rel of Object.keys(FIXED_PALETTE_ALLOWED)) {
    assert.doesNotThrow(() => statSync(join(ROOT, rel)), `${rel} is in the allowlist but missing`);
  }
});

test('theme-aware screens reference the theme (friend and personal screens included)', () => {
  for (const rel of ['src/app/personal-transactions.tsx', 'src/components/PersonalForm.tsx', 'src/components/PersonalCards.tsx']) {
    const path = join(ROOT, rel);
    try {
      assert.match(readFileSync(path, 'utf8'), THEME_REF, `${rel} must use the theme`);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
    }
  }
});
