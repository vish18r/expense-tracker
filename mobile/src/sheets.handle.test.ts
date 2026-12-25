import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Every slide-up bottom sheet must have a grab handle that starts a swipe-to-dismiss.
// Scrolling and inputs in the body are not part of the drag, so they are not checked here.
const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

const SHEETS: Record<string, RegExp> = {
  'src/components/IncomeSheet.tsx': /GestureDetector gesture=\{sheetPan\}/,
  'src/components/ShopUI.tsx': /GestureDetector gesture=\{drag\}/,
  'src/components/IncomeSources.tsx': /<SheetHandle gesture=\{sheetPan\}/,
  'src/components/PersonalForm.tsx': /<SheetHandle gesture=\{sheetPan\}/,
  'src/ui/kit.tsx': /<SheetHandle gesture=\{sheetPan\}/,
};

test('every slide-up sheet has a grab handle that drags it', () => {
  for (const [rel, handle] of Object.entries(SHEETS)) {
    assert.match(read(rel), handle, `${rel} must have a drag handle`);
  }
});

test('the shared drag hook only dismisses from the handle gesture', () => {
  const src = read('src/ui/sheetDrag.tsx');
  assert.match(src, /GestureDetector gesture=\{gesture\}/, 'drag is attached to the handle only');
  assert.match(src, /translationY > 0/, 'upward pull is resisted');
  assert.match(src, /> 120 \|\| e\.velocityY > 800/, 'dismiss threshold is 120 px or 800 px/s');
});
