import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLOR_THEMES, isColorThemeId, lightPalette, darkPalette, paletteFor } from './theme';
import { animationsEnabled, motionDuration, MOTION } from './motion';

// Reduced motion: both the phone's setting and the app's switch must allow animation.
test('animations run only when neither reduce-motion setting is on', () => {
  assert.equal(animationsEnabled(false, false), true);
  assert.equal(animationsEnabled(true, false), false, 'phone reduce-motion turns animation off');
  assert.equal(animationsEnabled(false, true), false, 'app "Reduce animations" turns animation off');
  assert.equal(animationsEnabled(true, true), false);
});

test('reduced motion makes every duration 0 ms', () => {
  for (const ms of [0, 150, 200, 250, 350, 600]) {
    assert.equal(motionDuration(ms, true), 0, `duration ${ms} with reduce-motion`);
  }
});

test('normal motion clamps durations to the 180–350 ms range', () => {
  assert.equal(motionDuration(50, false), MOTION.fast);
  assert.equal(motionDuration(200, false), 200);
  assert.equal(motionDuration(900, false), MOTION.slow);
});

test('only Original follows light and dark mode, all accent themes stay black', () => {
  for (const t of COLOR_THEMES) {
    const light = paletteFor(t.id, false);
    const dark = paletteFor(t.id, true);
    if (t.id === 'original') {
      assert.equal(light, lightPalette);
      assert.equal(dark, darkPalette);
      assert.notEqual(light.background, dark.background);
      continue;
    }
    if (['lavender-white','titanium-silver','champagne-gold','arctic-white','sky-blue'].includes(t.id)) {
      assert.equal(light.isDark, false);
      assert.equal(light.blackTheme, false);
      continue;
    }
    assert.equal(light, dark);
    assert.equal(light.isDark, true);
    assert.equal(light.blackTheme, true);
    assert.equal(light.primary, t.accent);
    assert.deepEqual([light.background,light.card,light.surface,light.textPrimary,light.textSecondary],
      ['#000000','#121212','#1C1C1C','#FFFFFF','#B0B0B0']);
    assert.equal(light.income,darkPalette.income);
    assert.equal(light.expense,darkPalette.expense);
  }
});

test('switching appearance mode keeps the same colour theme id', () => {
  const id = 'royal-purple';
  assert.equal(isColorThemeId(id), true);
  const light = paletteFor(id, false);
  const dark = paletteFor(id, true);
  assert.notEqual(light.primary, lightPalette.primary, 'royal purple is not the Original light primary');
  assert.notEqual(dark.primary, darkPalette.primary, 'royal purple is not the Original dark primary');
});

test('a stored theme id that no longer exists falls back to the Original Theme on both modes', () => {
  for (const stored of ['removed-theme', 'DEEP-OCEAN', ' ', 'null']) {
    assert.equal(isColorThemeId(stored), false, `${stored} is not a valid id`);
    assert.deepEqual(paletteFor(stored, false), lightPalette);
    assert.deepEqual(paletteFor(stored, true), darkPalette);
  }
});

test('every theme keeps readable text on its background in both modes', () => {
  for (const t of COLOR_THEMES) {
    for (const dark of [false, true]) {
      const p = paletteFor(t.id, dark);
      assert.notEqual(p.textPrimary.toUpperCase(), p.background.toUpperCase(), `${t.id} ${dark ? 'dark' : 'light'} text differs from background`);
    }
  }
});
