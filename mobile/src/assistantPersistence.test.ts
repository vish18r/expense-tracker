import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {phone} from './sqliteFixture';
import * as tools from './assistantTools';
import * as commands from './assistantPlan';
import type {Review} from './assistantActions';

test('journal serializes submissions, survives reload, and separates accounts',async()=>{
 const real=phone();
 try{
  const load=()=>real.load<typeof import('./assistantJournal')>('assistantJournal',{
   ...real.deps,...real.api,getToken:async()=> 'session',CryptoDigestAlgorithm:{SHA256:'sha256'},
   digestStringAsync:(_:string,data:string)=>createHash('sha256').update(data).digest('hex')
  });
  const p=commands.plan('add cash expense medicine 10','ADMIN')!;
  let writes=0;
  const submit=async()=>{writes++;return 'ok';};
  const module=load();
  const results=await Promise.allSettled([module.protectAction(p,'session',submit),module.protectAction(p,'session',submit)]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  await assert.rejects(load().protectAction(p,'session',submit),/RECENT_ACTION/);
  const journal=await real.api.getSyncMeta('ayra-journal:'+real.owner);
  assert.ok(journal&&!journal.includes('medicine'));
  real.switchViewer('other');
  await load().protectAction(p,'session',submit);
  assert.equal(writes,2);
  await assert.rejects(load().protectAction(p,'old',submit),/Session changed/);
 }finally{real.sqlite.close();}
});

test('real SQLite changes, reports and account-scoped notes',async()=>{
 const real=phone();
 try{
  const {extra}=real.load<typeof import('./assistantExtra')>('assistantExtra',{
    ...real.deps,...real.api,...tools,...commands,formatMoney:String,syncNow:async()=>{}
  });
  const date='2026-12-26';
  const review=(summary:string,score:number,run:Review['run'])=>({summary,score,run});
  const request=(p:tools.Extra)=>extra(p,'en-IN',date,'test',review);
  const accept=async(p:tools.Extra)=>{
    const result=await request(p);assert.ok(typeof result!=='string');await result.run(false);
  };
  await real.api.saveTransaction({amount:5,type:'expense',category:'Medicine',note:'',date,payment:'Cash',receiptUri:null});
  const change=await request({kind:'change',remove:false,amount:10});
  assert.equal((await real.api.monthSummary('2026-12')).expense,5);
  assert.ok(typeof change!=='string');await change.run(false);
  assert.match(String(await request({kind:'report',period:'today',metric:'expense'})),/Expenses 10/);
  await accept({kind:'change',remove:true});
  assert.equal((await real.api.monthSummary('2026-12')).expense,0);
  await accept({kind:'note',body:'Test reminder',remind:false});
  await accept({kind:'note',body:'Test reminder',remind:false});
  assert.equal(await request({kind:'notes'}),'Test reminder');
  real.switchViewer('other');
  assert.equal(await request({kind:'notes'}),'No notes.');
 }finally{real.sqlite.close();}
});


test('correction updates the selected record even after a later insertion, undo needs approval',async()=>{
 const real=phone();
 try{
   const {extra}=real.load<typeof import('./assistantExtra')>('assistantExtra',{
     ...real.deps,...real.api,...tools,...commands,formatMoney:String,syncNow:async()=>{}
   });
   const date='2026-12-26';
   const row={amount:500,type:'expense' as const,category:'Medicine',note:'',payment:'Cash',date,receiptUri:null};
   const id=await real.api.saveTransaction(row);
   const other=await real.api.saveTransaction({...row,amount:40});
   const request=(p:tools.Extra)=>extra(p,'en-IN',date,'test',(summary,score,run)=>({summary,score,run}));
   const update=await request({kind:'change',id,amount:300,category:'Food',payment:'UPI',yesterday:true,remove:false});
   assert.equal((await real.api.getTransaction(id))?.amount,500);
   assert.ok(typeof update!=='string');await update.run(false);
   const updated=await real.api.getTransaction(id);
   assert.equal(updated?.amount,300);assert.equal(updated?.category,'Food');
   assert.equal(updated?.payment,'UPI');assert.equal(updated?.date,'2026-12-25');
   assert.equal((await real.api.getTransaction(other))?.amount,40);
   const undo=await request({kind:'change',id,remove:true});
   assert.equal((await real.api.monthSummary('2026-12')).expense,340);
   assert.ok(typeof undo!=='string');await undo.run(false);
   assert.equal((await real.api.monthSummary('2026-12')).expense,40);
 }finally{real.sqlite.close();}
});
