import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categoryGlyphName, suggestCategoryIcon } from './categoryIcons';

test('default categories keep their icons', () => {
  assert.equal(suggestCategoryIcon('Food'), 'restaurant');
  assert.equal(suggestCategoryIcon('Travel'), 'car');
  assert.equal(suggestCategoryIcon('Other'), 'card');
});

test('custom names get a relevant icon from their keywords', () => {
  assert.equal(suggestCategoryIcon('Market'), 'cart');
  assert.equal(suggestCategoryIcon('Weekly groceries'), 'cart');
  assert.equal(suggestCategoryIcon('Chai'), 'cafe');
  assert.equal(suggestCategoryIcon('Drink'), 'beer');
  assert.equal(suggestCategoryIcon('Cold drinks'), 'beer');
  assert.equal(suggestCategoryIcon('Water bill'), 'flash');
  assert.equal(suggestCategoryIcon('Barber shop'), 'cut');
  assert.equal(suggestCategoryIcon('Business travel'), 'storefront');
});

test('whole words only: short keywords do not match inside other words', () => {
  assert.equal(suggestCategoryIcon('Cart'), 'pricetag');
  assert.equal(suggestCategoryIcon('Business'), 'trending-up');
  assert.equal(suggestCategoryIcon('Chaincode'), 'pricetag');
});

test('an unknown name gets the tag icon', () => {
  assert.equal(suggestCategoryIcon('Zxqv'), 'pricetag');
});

test('a picked icon wins over the suggestion, and an invalid pick is ignored', () => {
  assert.equal(categoryGlyphName('Market', 'wine'), 'wine');
  assert.equal(categoryGlyphName('Market', 'not-an-icon'), 'cart');
  assert.equal(categoryGlyphName('Market', null), 'cart');
});
