import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fonts } from './theme';

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');
const THEME_REF = /useTheme\b|useStyles\b|useThemeMode\b|from\s+['"][./]*(?:[\w/]*\/)?(?:theme|themeMode)['"]/;

// Dialogs, modal menus, bottom sheets and overlays. Each one must draw its colours from the theme.
const SURFACES = [
  'src/components/AppHeader.tsx',
  'src/components/home/AccountMenu.tsx',
  'src/components/SideMenu.tsx',
  'src/components/IncomeSheet.tsx',
  'src/ui/SuccessBurstHost.tsx',
];

// Modal wrapper with no colours of its own: its children draw the themed colours.
const COLOURLESS_CONTAINERS = ['src/ui/Overlay.tsx'];
const COLOUR_KEY = /\b(backgroundColor|borderColor|color|tintColor|shadowColor)\s*:/;

test('every dialog, modal menu, bottom sheet and overlay reads the theme', () => {
  for (const rel of SURFACES) {
    statSync(join(ROOT, rel));
    assert.match(read(rel), THEME_REF, `${rel} must use the theme`);
  }
});

test('modal containers set no colours of their own', () => {
  for (const rel of COLOURLESS_CONTAINERS) {
    assert.doesNotMatch(read(rel), COLOUR_KEY, `${rel} must not set colours`);
  }
});

test('the surfaces that use <Modal> are all in the checked list', () => {
  // Any file that renders a <Modal> must be covered by the test above.
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name.endsWith('.tsx') && !/\.test\.tsx$/.test(name) && readFileSync(full, 'utf8').includes('<Modal')) {
        found.push(full.slice(ROOT.length + 1).split('\\').join('/'));
      }
    }
  };
  walk(join(ROOT, 'src'));
  const missing = found.filter((f) => !SURFACES.includes(f) && !COLOURLESS_CONTAINERS.includes(f));
  assert.deepEqual(missing, [], `Modal files missing from the theme check:\n${missing.join('\n')}`);
});

test('font weights are unchanged from the pre-theme baseline (Times New Roman stack is not touched by themes)', () => {
  assert.deepEqual({ ...fonts }, { regular: '400', medium: '500', semiBold: '600', bold: '700' });
});

test('theme modules do not import role, permission or route-guard code', () => {
  const forbidden = /from\s+['"][./]*(?:[\w/]*\/)?(?:useRole|viewRoutes|menuItems|RoleGuard|PermissionsHost)['"]/;
  for (const rel of ['src/themeMode.tsx', 'src/theme.ts', 'src/ui/Chip.tsx', 'src/ui/SelectionRing.tsx', 'src/motion.ts']) {
    assert.doesNotMatch(read(rel), forbidden, `${rel} must not depend on permissions`);
  }
});
