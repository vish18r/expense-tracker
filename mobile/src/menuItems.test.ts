import { test } from 'node:test';
import assert from 'node:assert/strict';
import { badgeText, canOpenRoute, isActiveItem, normalizePath, visibleMenuItems } from './menuItems';

const labels=(role:unknown)=>visibleMenuItems(role).map(i=>i.label);

test('Daily income is last, after Daily collection',()=>{
  const order=['Home','Dashboard','Personal Transactions','Categories','Messages','Profile','Settings','Daily collection','Daily income'];
  for(const role of ['USER',undefined])assert.deepEqual(labels(role),order);
  for(const role of ['ADMIN','SUPER_ADMIN'])assert.deepEqual(labels(role),[...order.slice(0,7),...(role==='SUPER_ADMIN'?['All Users']:[]),'User management','Khata book','Baki tracker',...order.slice(7)]);
  assert.deepEqual(labels('GENERAL_USER'),[]);
  for(const path of ['/dashboard','/profile','/shop-dashboard','/shop-profile','/users','/admin','/home','/daily-income','/search'])assert.equal(canOpenRoute('GENERAL_USER',path),false);
  assert.deepEqual(labels('STAFF'),['Home','Profile','Daily collection','Daily income']);
  assert.equal(canOpenRoute('STAFF','/daily-income'),true);
  assert.equal(canOpenRoute('STAFF','/admin-income'),false);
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

test('Admin header action is guarded by role',()=>{
  for(const role of ['STAFF','USER',undefined])assert.equal(canOpenRoute(role,'/admin-daily'),false);
  assert.equal(canOpenRoute('SUPER_ADMIN','/admin-daily'),true);
});

test('a missing role cannot open either admin view',()=>{
  for(const role of [undefined,null,'unknown'])for(const route of ['/admin-daily','/admin-income'])
    assert.equal(canOpenRoute(role,route),false);
});
test('staff drawer remains restricted regardless of case',()=>{
  assert.deepEqual(labels('staff'),labels('STAFF'));
});
test('income icon differs from the collection storefront',()=>{
  const items=visibleMenuItems('USER');
  assert.notEqual(items.at(-1)?.icon,items.at(-2)?.icon);
});

test('All Users directory and direct navigation require a super admin',()=>{
  for(const role of ['USER','STAFF','ADMIN','GENERAL_USER',undefined,'SUPER_ADMIN']){
    assert.equal(labels(role).includes('All Users'),role==='SUPER_ADMIN');
    assert.equal(canOpenRoute(role,'/admin-users'),role==='SUPER_ADMIN');
  }
});
