import {test} from 'node:test';
import assert from 'node:assert/strict';
import {phone} from './sqliteFixture';
import {randomUUID} from 'node:crypto';
import type {Row} from './shop';

test('Khata retries a lost response without duplicates and isolates local accounts',async()=>{
 const device=phone();
 const {fetchText}=device.load<typeof import('./api/client')>('api/client',{});
 const store=device.load<typeof import('./shop')>('shop',{...device.deps,...device.api,fetchText,
  rememberRole:async()=>{},getToken:()=> 'fixture',getServerAddress:()=> 'https://example.test'});
 const draft={partyName:'Example',itemName:'Sample',amountPaise:100,note:''};
 await store.addLocal(draft);
 await store.addLocal(draft);
 assert.equal((await store.localRows()).length,2);
 const remote=new Map<string,Row>();
 const original=globalThis.fetch;
 let checks=0;
 let interrupted=true;
 try{
  globalThis.fetch=async (url,init)=>{
   assert.ok(['GET','POST'].includes(init?.method??'GET'));
   if(String(url).endsWith('auth/me')){checks++;return Response.json({role:'GENERAL_USER',id:device.owner});}
   if(init?.method==='POST'){
    const d=JSON.parse(String(init.body));
    if(!remote.has(d.clientId))remote.set(d.clientId,{id:randomUUID(),client_id:d.clientId,added_by:device.owner,
     party_name:d.partyName,item_name:d.itemName,amount_paise:d.amountPaise,note:d.note,revision:0,occurred_at:d.occurredAt});
    if(interrupted){interrupted=false;throw Error('Disconnected')}
    return Response.json({});
   }
   return Response.json([...remote.values()]);
  };
  await assert.rejects(store.syncKhata());
  await store.syncKhata();
  assert.equal(remote.size,2);
  assert.equal(checks,2);
  await store.syncKhata({token:'fixture',me:{role:'GENERAL_USER',id:device.owner} as import('./api/client').MeResponse});
  assert.equal(checks,2);
  await assert.rejects(store.syncKhata({token:'stale',me:{} as import('./api/client').MeResponse}));
  assert.equal((await store.localRows()).filter(r=>r.pending).length,0);
  await store.clearMemberRows(device.owner);
  assert.equal((await store.localRows()).length,0);
  await store.syncKhata();
  assert.equal((await store.localRows()).length,2);
  const fresh=phone();
  fresh.switchViewer(device.owner);
  const restore=fresh.load<typeof import('./shop')>('shop',{...fresh.deps,fetchText,
    rememberRole:async()=>{},getToken:()=> 'fixture',getServerAddress:()=> 'https://example.test'});
  await restore.syncKhata();
  assert.equal((await restore.localRows()).length,2);
  device.switchViewer(randomUUID());
  assert.equal((await store.localRows()).length,0);
 } finally {globalThis.fetch=original}
});
