import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {collectionColors} from './theme';
import {phone} from './sqliteFixture';
import {ledgerStats,incomeStats,incomeQuestion,incomeHit,matchIncome} from './incomeStats';
import {istDateKey,dayRange} from './collectionStats';
import {mergeHits} from './search';

function sale(time=Date.now()){
  return {clientId:randomUUID(),sourceId:'CASH',customerName:'Example',note:'Sample',amountPaise:25000,occurredAt:time};
}

test('manual identities, source reconciliation and IST midnight',async()=>{
  const {income,sqlite}=phone();
  const before=Date.parse('2026-12-21T18:29:00Z');
  for(let i=0;i<40;i++)await income.writeIncome(sale(before),'USER','Example');
  await income.writeIncome({...sale(before+120000),sourceId:'UPI'},'USER','Example');
  const all=await income.incomeRows('USER');
  assert.equal(new Set(all.map(r=>r.clientId)).size,41);
  const d=dayRange('2026-12-21');
  assert.equal((await income.incomeRows('USER',d.start,d.end)).length,40);
  const stats=incomeStats(all);
  assert.equal(stats.best[1],40*25000);
  assert.equal(stats.total,[...stats.sources.values()].reduce((n,g)=>n+g.paise,0));
  assert.equal(all.filter(matchIncome('example cash 100-300',[])).length,40);
  assert.equal(all.filter(matchIncome('>500',[])).length,0);
  sqlite.close();
});

test('offline queue, interrupted sync, restore from empty SQLite and void replay',async()=>{
  const first=phone();
  const source={clientId:randomUUID(),name:'Example',icon:'X',color:collectionColors[0],sort:0,updatedAt:0,deletedAt:null};
  await first.income.writeSources([source],'SUPER_ADMIN');
  const initial=sale();
  await first.income.writeIncome(initial,'SUPER_ADMIN','Sample');
  const [row]=await first.income.incomeRows('SUPER_ADMIN');
  await first.income.writeIncome({...initial,sourceId:source.clientId},'SUPER_ADMIN','Sample',row);
  const second=sale();
  await first.income.writeIncome(second,'SUPER_ADMIN','Sample');
  const removed=(await first.income.incomeRows('SUPER_ADMIN')).find(x=>x.clientId===second.clientId)!;
  await first.income.writeIncome(removed,'SUPER_ADMIN','Sample',removed,true);
  const server=new Map<string,Map<string,any>>();
  let online=false;
  async function apiFetch(path:string,options?:{body:string}){
    if(!online)throw new Error('offline');
    const kind=path.includes('sources')?'sources':'entries';
    const stored=server.get(kind)??new Map<string,any>();
    server.set(kind,stored);
    if(options){
      for(const r of JSON.parse(options.body).items){
        stored.set(r.clientId,{...r,addedBy:first.owner,authorName:'Example'});
      }
      return stored.size;
    }
    return {items:[...stored.values()],nextCursor:null};
  }
  function client(p:ReturnType<typeof phone>){
    return p.load<typeof import('./dailyCloudSync')>('dailyCloudSync',
      {...p.api,...p.income,...p.deps,apiFetch,isLoggedIn:async()=>true});
  }
  const cloud=client(first);
  assert.equal(await cloud.syncIncome(),false);
  assert.equal(await first.income.incomePendingCount(),5);
  online=true;
  assert.ok(await cloud.syncIncome());
  assert.equal(await first.income.incomePendingCount(),0);
  const fresh=phone();
  fresh.switchViewer(first.owner);
  const restore=client(fresh);
  assert.ok(await restore.syncIncome());
  const restored=await fresh.income.incomeRows('SUPER_ADMIN');
  assert.equal(restored.length,1);
  assert.equal(restored[0].sourceId,source.clientId);
  assert.equal((await fresh.income.incomeSources())[0].name,source.name);
  assert.equal(incomeStats(restored).total,incomeStats(await first.income.incomeRows('SUPER_ADMIN')).total);
  const remote=server.get('entries')!.get(initial.clientId);
  remote.updatedAt=remote.deletedAt=new Date(Date.now()+1000).toISOString();
  assert.ok(await restore.syncIncome());
  assert.equal((await fresh.income.incomeRows('USER')).length,0);
  remote.updatedAt=new Date(Date.now()+2000).toISOString();remote.deletedAt=null;
  assert.ok(await restore.syncIncome());
  assert.equal((await fresh.income.incomeRows('USER')).length,1);
  first.sqlite.close();fresh.sqlite.close();
});

test('staff can read only their own rows today, including offline',async()=>{
  const {owner,income,switchViewer,sqlite}=phone();
  const now=Date.now();
  await income.writeIncome(sale(now-86400000),'USER','Example');
  await income.writeIncome(sale(now),'STAFF','Example');
  const iso=new Date(now).toISOString();
  await income.mergeIncomePage(owner,[{...sale(),createdAt:iso,updatedAt:iso,occurredAt:iso,addedBy:randomUUID(),
    authorName:'Sample',deletedAt:null,voidReason:null}]);
  assert.equal((await income.incomeRows('STAFF')).length,1);
  assert.equal((await income.incomeRows('SUPER_ADMIN')).length,3);
  await assert.rejects(income.writeIncome(sale(now-86400000),'STAFF','Sample'));
  await assert.rejects(income.writeSources([],'STAFF'));
  switchViewer(randomUUID());
  assert.equal((await income.incomeRows('SUPER_ADMIN')).length,0);
  sqlite.close();
});

for(const [name,read] of Object.entries({
  Home:(p:ReturnType<typeof phone>)=>p.api.listRecentTransactions(50),
  balance:(p:ReturnType<typeof phone>)=>p.api.allTimeTotals(),
  Dashboard:(p:ReturnType<typeof phone>)=>p.api.monthSummary(istDateKey(Date.now()).slice(0,7)),
  Insights:(p:ReturnType<typeof phone>)=>p.api.monthlyTrend([istDateKey(Date.now()).slice(0,7)]),
  transactions:(p:ReturnType<typeof phone>)=>p.api.searchLocal('Transactions'),
  collection:(p:ReturnType<typeof phone>)=>p.api.listCollectionBetween(0,Number.MAX_SAFE_INTEGER),
})){
  test('income leaves '+name+' unchanged',async()=>{
    const p=phone();
    const before=await read(p);
    await p.income.writeIncome(sale(),'USER','Example');
    assert.deepEqual(await read(p),before);
    p.sqlite.close();
  });
}

test('global sections stay separate and AI requires explicit shop intent',async()=>{
  const p=phone();
  await p.income.writeIncome(sale(),'USER','Example');
  const [row]=await p.income.incomeRows('USER');
  const hit=incomeHit(row);
  assert.deepEqual(mergeHits([hit,{...hit,scope:'Shop'},{...hit,scope:'Transactions'}],[]).map(g=>g.title),
    ['Daily income','Shop','Transactions']);
  for(const text of ["today's income","cash income this week","personal income today","shop collection today"])
    assert.equal(incomeQuestion(text),null);
  assert.ok(incomeQuestion("today's shop income"));
  assert.ok(incomeQuestion('shop cash income this week')?.cash);
  p.sqlite.close();
});

test('daily ledger isolates expenses through offline save, restore, edit and deletion',async()=>{
  const first=phone(),second=phone();
  const time=Date.parse('2026-12-21T18:29:00Z');
  await first.income.writeIncome({...sale(time),amountPaise:1000000},'USER','Sample');
  await first.income.writeIncome({...sale(time),expense:true,amountPaise:2000000},'USER','Sample');
  await first.income.writeIncome({...sale(time+120000),amountPaise:25},'USER','Sample');
  const range=dayRange('2026-12-21');
  const daily=await first.income.incomeRows('USER',range.start,range.end,true);
  assert.equal(ledgerStats(daily).net,-1000000);
  assert.equal(incomeStats(daily).total,1000000);
  assert.equal((await first.income.incomeRows('USER',range.start,range.end)).length,1);
  const pending=await first.income.pendingIncome(first.owner,'entries');
  const restored=pending.map(r=>({...JSON.parse(r.payload),addedBy:second.owner}));
  await second.income.mergeIncomePage(second.owner,restored);
  const read=()=>second.income.incomeRows('USER',0,undefined,true);
  const all=await read();
  assert.equal(ledgerStats(all).net,-999975);
  const expense=all.find(r=>r.expense)!;
  await second.income.writeIncome({...expense,amountPaise:1000000},'USER','Sample',expense);
  assert.equal(ledgerStats(await read()).net,25);
  await second.income.writeIncome(expense,'USER','Sample',expense,true);
  assert.equal(ledgerStats(await read()).net,1000025);
  first.sqlite.close();second.sqlite.close();
});
