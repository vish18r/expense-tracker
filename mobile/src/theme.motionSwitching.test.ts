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

// Global theme switching: the same theme id must give different light and dark palettes,
// so the appearance mode and the colour theme stay independent.
test('every theme gives a light palette and a dark palette', () => {
  for (const t of COLOR_THEMES) {
    const light = paletteFor(t.id, false);
    const dark = paletteFor(t.id, true);
    assert.notEqual(light.background, dark.background, `${t.id} light and dark backgrounds differ`);
    assert.equal(light.isDark, false, `${t.id} light palette is not dark`);
    assert.equal(dark.isDark, true, `${t.id} dark palette is dark`);
  }
});

test('switching appearance mode keeps the same colour theme id', () => {
  // A theme's light and dark palettes both come from its own six colours (its primary is the same family).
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
