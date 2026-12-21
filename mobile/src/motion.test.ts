import test from 'node:test';
import assert from 'node:assert/strict';
import { SPRING, animationsEnabled } from './motion';

test('reduce motion turns animations off when either the phone or the app asks for it', () => {
  assert.equal(animationsEnabled(false, false), true);
  assert.equal(animationsEnabled(true, false), false);
  assert.equal(animationsEnabled(false, true), false);
  assert.equal(animationsEnabled(true, true), false);
});

test('spring presets are positive numbers', () => {
  for (const preset of Object.values(SPRING)) {
    assert.ok(preset.damping > 0 && preset.stiffness > 0 && preset.mass > 0);
  }
});
