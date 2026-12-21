import {test} from 'node:test';
import assert from 'node:assert/strict';
import {phone} from './sqliteFixture';
import {randomUUID} from 'node:crypto';
// Run the actual Expo queries and migrations against in-memory SQLite.
test('manual IDs, capture deduplication, account scoping and outbox round trip', async () => {
  const {api,sqlite,switchViewer}=phone();
  const sale={source:'CASH',payerName:'Example',eventType:'CASH_SALE',amount:100,occurredAt:123456};
  for(let i=0;i<30;i++) {
    const clientId=randomUUID();
    await api.insertCollectionEntry({...sale,clientId});
  }
  const auto={...sale,source:'paytm_business',eventType:'UPI_SALE',fingerprint:'sample'};
  assert.equal(await api.insertCollectionEntry(auto),true);
  assert.equal(await api.insertCollectionEntry(auto),false);
  const rows=await api.listCollectionBetween(0,200000);
  assert.equal(rows.length,31);
  await api.indexMessages([{smsId:'sample',sender:'Bank',merchant:'Sample',amount:250,date:'2026-12-15'}]);
  const sms=await api.searchLocal('Messages');
  assert.equal(sms.length,1);
  assert.equal(sms[0].detail,'Bank');
  assert.ok(!('rawBody' in sms[0]));
  assert.equal((await api.searchLocal('Shop')).length,31);
  assert.equal((await api.searchLocal('Transactions')).length,0);
  assert.equal((await api.searchLocal('Payees')).length,0);
  assert.ok((await api.searchLocal('Categories')).length);
  const manual=rows[1];
  await api.editIncome(manual.id,'CARD','','Example',12345,123457);
  const pending=await api.listDailyOutbox(500);
  const edited=pending.find(x=>x.id===manual.id)!;
  assert.equal(edited.amount_paise,12345);
  await api.markCollectionReversed(manual.id);
  await api.markDailyUploaded(manual.id,edited.updated_at);
  assert.equal((await api.listDailyOutbox(500)).find(x=>x.id===manual.id)?.reversed,1);
  switchViewer(randomUUID());
  assert.equal((await api.searchLocal('Messages')).length,0);
  assert.equal((await api.searchLocal('Shop')).length,0);
  assert.equal((await api.listCollectionBetween(0,200000)).length,0);
  assert.equal((await api.listDailyOutbox(500)).length,0);
  const remote={...sale,clientId:randomUUID(),fingerprint:'sample2',updatedAt:234567,deleted:false};
  await api.applyDailyFromServer(remote);
  await api.applyDailyFromServer({...remote,updatedAt:234568,amount:101});
  assert.equal((await api.listCollectionBetween(0,200000))[0].amount,101);
  await api.applyDailyFromServer({...remote,updatedAt:234569,deleted:true});
  assert.equal((await api.listCollectionBetween(0,200000)).length,0);
  await api.applyDailyFromServer({...remote,updatedAt:234570,deleted:false});
  assert.equal((await api.searchLocal('Shop')).length,1);
  sqlite.close();
});
