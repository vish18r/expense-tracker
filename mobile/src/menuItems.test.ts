import { test } from 'node:test';
import assert from 'node:assert/strict';
import { badgeText, canOpenRoute, isActiveItem, normalizePath, visibleMenuItems } from './menuItems';

const labels = (role: unknown, opts?: { adminAvailable?: boolean }) => visibleMenuItems(role, opts).map((i) => i.label);

test('menu order is fixed and Daily collection is always last', () => {
  const all = ['Home', 'Dashboard', 'Categories', 'Import from message', 'Profile', 'Settings', 'Daily collection'];
  assert.deepEqual(labels('USER'), all);
  assert.equal(labels('USER').at(-1), 'Daily collection');
  assert.equal(visibleMenuItems('USER').at(-1)?.separatorAbove, true);
});

test('unknown or absent role (old server) sees everything except Admin', () => {
  assert.deepEqual(labels(undefined), labels('USER'));
  assert.deepEqual(labels(null), labels('USER'));
  assert.deepEqual(labels('something-else'), labels('USER'));
});

test('STAFF sees only Home, Profile and Daily collection (last)', () => {
  assert.deepEqual(labels('STAFF'), ['Home', 'Profile', 'Daily collection']);
  assert.deepEqual(labels('staff'), ['Home', 'Profile', 'Daily collection']);
});

test('Admin appears only for SUPER_ADMIN, between Settings and Daily collection, and only once the route exists', () => {
  assert.deepEqual(labels('SUPER_ADMIN', { adminAvailable: false }), labels('USER'));
  assert.deepEqual(labels('SUPER_ADMIN', { adminAvailable: true }), [
    'Home', 'Dashboard', 'Categories', 'Import from message', 'Profile', 'Settings', 'Admin', 'Daily collection',
  ]);
  assert.ok(!labels('USER', { adminAvailable: true }).includes('Admin'));
  assert.ok(!labels('STAFF', { adminAvailable: true }).includes('Admin'));
});

test('route guard: STAFF cannot open hidden screens, others can', () => {
  for (const href of ['/dashboard', '/categories', '/import-sms', '/settings']) {
    assert.equal(canOpenRoute('STAFF', href), false, href);
    assert.equal(canOpenRoute('USER', href), true, href);
    assert.equal(canOpenRoute('SUPER_ADMIN', href), true, href);
  }
  for (const href of ['/home', '/profile', '/daily-collection']) assert.equal(canOpenRoute('STAFF', href), true, href);
});

test('active item matches with or without route groups and trailing slashes', () => {
  assert.equal(isActiveItem('/dashboard', '/dashboard'), true);
  assert.equal(isActiveItem('/(tabs)/dashboard', '/dashboard'), true);
  assert.equal(isActiveItem('/dashboard/', '/dashboard'), true);
  assert.equal(isActiveItem('/home', '/dashboard'), false);
  assert.equal(isActiveItem('/', '/home'), true);
  assert.equal(isActiveItem('/daily-collection', '/dashboard'), false);
  assert.equal(normalizePath('/(tabs)/home?x=1'), '/home');
});

test('badge is hidden at zero and shows the count otherwise', () => {
  assert.equal(badgeText(0), null);
  assert.equal(badgeText(-3), null);
  assert.equal(badgeText(12), '12');
  assert.equal(badgeText(150), '99+');
});
