import {test} from 'node:test';
import assert from 'node:assert/strict';
import {matcher,mergeHits} from './search';

const now=Date.parse('2026-12-14T18:31:00Z');
test('case, accents, every word, source and direction',()=>{
  assert.ok(matcher('CafÉ CASH income')('Income · cash · cafe'));
  assert.ok(!matcher('Café cash')('Cafe card'));
  assert.ok(!matcher('nothing')('income'));
  assert.ok(matcher('paytm')('Paytm'));
  assert.ok(matcher('bank transfer')('BANK_TRANSFER'));
});
test('exact amounts, inequalities and inclusive ranges',()=>{
  assert.ok(matcher('250')('',250));
  assert.ok(!matcher('250')('',1250));
  assert.ok(!matcher('>500')('',500));
  assert.ok(matcher('>500')('',500.01));
  for(const n of [100,250,300])assert.ok(matcher('100-300')('',n));
  assert.ok(!matcher('100-300')('',301));
});
test('date terms use the IST day, Monday week and month or day phrases',()=>{
  for(const q of ['today','this week','dec 2026','15 dec','2026-12-15'])
    assert.ok(matcher(q,now)('',1,'2026-12-15'));
  assert.ok(matcher('yesterday',now)('',1,'2026-12-14'));
  assert.ok(!matcher('today',now)('',1,'2026-12-14'));
  assert.ok(!matcher('this week',now)('',1,'2026-12-13'));
});
test('only matching IDs in the same section merge and the phone wins',()=>{
  const personal={id:'one',scope:'Transactions',title:'Example',localId:4};
  const groups=mergeHits([personal],[{...personal,localId:undefined},{...personal,scope:'Shop'}]);
  assert.deepEqual(groups.map(x=>x.title),['Transactions','Shop']);
  assert.deepEqual(groups[0].data,[personal]);
  assert.deepEqual(mergeHits([],[]),[]);
});
