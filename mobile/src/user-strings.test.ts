import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

// Old names must not appear in anything the user sees. Route paths (import-sms) and code identifiers stay.
const SRC = join(process.cwd(), 'src');
const BANNED = [/Import from SMS/i, /AI assistant/, /AI Chat/, /Expense Tracker AI/];

function files(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...files(full));
    else if (/\.(ts|tsx)$/.test(name) && !name.endsWith('.test.ts')) out.push(full);
  }
  return out;
}

test('no old AI or SMS names in user-facing text', () => {
  const offenders: string[] = [];
  for (const file of files(SRC)) {
    readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
      if (BANNED.some((re) => re.test(line))) offenders.push(`${relative(process.cwd(), file)}:${i + 1}: ${line.trim()}`);
    });
  }
  assert.deepEqual(offenders, [], offenders.join('\n'));
});
