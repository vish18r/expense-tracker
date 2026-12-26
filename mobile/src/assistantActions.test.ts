import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {phone} from './sqliteFixture';
import * as tools from './assistantTools';
import * as parser from './assistantPlan';
import type {prepare as Prepare} from './assistantActions';

function fixture(real?:ReturnType<typeof phone>){
 const calls:{path:string;data:any}[]=[];
 let session='initial';
 const mock={
   ...parser,...tools,protectAction:(_p:unknown,_t:string,run:()=>Promise<string>)=>run(),syncNow:async()=>{},randomUUID:()=> 'fixture',getToken:async()=>session,istDateKey:()=> '2026-12-01',
   formatMoney:String,canOpenRoute:()=>true,listCategories:async()=>[{name:'Medicine'},{name:'Other'}],
   saveTransaction:async(data:unknown)=>calls.push({path:'regular',data}),
   writeIncome:async(data:unknown)=>calls.push({path:'daily',data}),syncIncome:async()=>true,
   personal:async(path:string,method:string,data:unknown)=>{
    if(!method)return {items:[],hasNext:false};
    calls.push({path,data});return {id:'created'};
   },refreshPersonal:async()=>{},updateProfileName:async(data:string)=>calls.push({path:'rename',data}),
   refreshWhoAmI:async()=>{},fetchMe:async()=>({role:'ADMIN',shopName:'Fixture'}),
   request:async(path:string,_method:string,data:unknown)=>{calls.push({path,data});return {sent:true};},
 };
 if(real)Object.assign(mock,{
    listCategories:real.api.listCategories,saveTransaction:real.api.saveTransaction,writeIncome:real.income.writeIncome,
 });
 const api={} as {prepare:typeof Prepare};
 const code=ts.transpileModule(readFileSync('src/assistantActions.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('exports','require',code)(api,()=>mock);
 const review=async(raw:string,lang:parser.Lang='en-IN')=>{
   const action=parser.plan(raw,'ADMIN')!;
   const result=await api.prepare(action,lang,{ready:true,name:'',email:'',role:'ADMIN'},()=>{});
   if(typeof result==='string')throw Error('Review missing');
   return result;
 };
 return {review,calls,change:()=>{session='changed';}};
}

test('review is read only, is consumed once, and keeps regular and daily writes separate',async()=>{
 const {review,calls}=fixture();
 const regular=await review('add 10 rupees expense medical cash');
 assert.equal(calls.length,0);
 await regular.run(true);
 await assert.rejects(regular.run(false));
 assert.equal(calls.length,1);
 assert.equal(calls[0].data.category,'Medicine');
 assert.match(calls[0].data.note,/repeated/);
 await (await review('add daily expense 2K')).run(false);
 assert.equal(calls[1].path,'daily');
 assert.equal(calls[1].data.amountPaise,200000);
 assert.equal(calls[1].data.expense,true);
});
test('friend creation precedes transfer and stale confirmations cannot write',async()=>{
 const {review,calls,change}=fixture();
 const payment=await review('create friend Anand and give 10K');
 assert.equal(calls.length,0);
 await payment.run(false);
 assert.deepEqual(calls.map(c=>c.path),['/friends','/transactions']);
 assert.equal(calls[1].data.friendId,'created');
 assert.equal(calls[1].data.transactionType,'MONEY_GIVEN');
 const rename=await review('change my name to New Name');
 change();await assert.rejects(rename.run(false));assert.equal(calls.length,2);
});
test('subuser uses existing shop, no role or password supplied',async()=>{
 const {review,calls}=fixture();
 const user=await review('create user Example Name example@example.invalid 0000000000');
 assert.ok(user.private);assert.equal(calls.length,0);
 await user.run(false);
 assert.equal(calls[0].path,'users');
 assert.deepEqual(Object.keys(calls[0].data).sort(),['email','firstName','lastName','mobile','shopName']);
});


test('spoken requests write to actual SQLite and update only the intended dashboard',async()=>{
 const real=phone();
 try{
  const {review}=fixture(real);
  for(const text of ["Add 10 rupees to today's medical expenses. I paid in cash.",
    'आज मेडिकल का 10 रुपये खर्च जोड़ दो, कैश में दिया।',
    'ಇವತ್ತು ಮೆಡಿಕಲ್ ಖರ್ಚು 10 ರೂಪಾಯಿ ಸೇರಿಸು, ಕ್ಯಾಶ್ ಕೊಟ್ಟಿದ್ದೇನೆ.',
    'Hi AI, can we add today expensive 10 rupees?',
    'Hey, Hi, Hi AI, can we add 10 rupees, my expense today? Today this day I buy with cash, category is medical like that',
    'आज दस रुपये दवा का खर्च जोड़ो','ಇಂದು ಹತ್ತು ರೂಪಾಯಿ ಔಷಧ ಖರ್ಚು ಸೇರಿಸಿ']){
    const action=parser.plan(text,'ADMIN')!;
    assert.equal(parser.directEntry(action,text),true);
    const receipt=await (await review(text)).run(false);
    assert.match(receipt,/recorded.*10.*expense/i);
  }
  const month=await real.api.monthSummary('2026-12');
  assert.equal(month.expense,70);
  const entries=await real.api.listTransactions('2026-12','');
  assert.equal(entries.filter(r=>r.category==='Medicine'&&r.payment==='Cash').length,6);
  const daily=await review('add daily income 2000');
  await daily.run(false);
  assert.equal((await real.income.incomeRows('ADMIN'))[0].amountPaise,200000);
  assert.equal((await real.api.monthSummary('2026-12')).income,0);
 }finally{real.sqlite.close();}
});
test('low confidence, questions and personal transfers cannot skip review',()=>{
 for(const text of ['did I add expense 10','add expense 10 or 20','add personal transaction give Anand 2K','add expense yesterday 20','add expense 10 if possible']){
  const action=parser.plan(text,'ADMIN');
  if(action)assert.equal(parser.directEntry(action,text),false);
 }
 const text='Add expense 10';
 assert.equal(parser.directEntry(parser.plan(text,'ADMIN')!,text,50),false);
});

test('Hindi speech from Ayra screenshot directly adds one rupee to Home',async()=>{
 const real=phone();
 try{
  const {review}=fixture(real);
  const text='आज का ₹1 ऐड';
  const action=parser.plan(text,'ADMIN');
  assert.ok(action?.kind==='payment');
  assert.ok(parser.directEntry(action,text));
  const receipt=await (await review(text,'hi-IN')).run(false);
  assert.match(receipt,/दर्ज किया/);
  assert.match(receipt,/नकद/);
  const rows=await real.api.listTransactions('2026-12','');
  assert.equal(rows.length,1);
  assert.equal(rows[0].amount,1);
  assert.equal(rows[0].type,'expense');
  assert.equal(rows[0].payment,'Cash');
  assert.equal((await real.api.monthSummary('2026-12')).expense,1);
 }finally{real.sqlite.close();}
});
test('mixed-language speech variants and previous chat instructions',()=>{
 for(const text of ['आज का ₹१ एड करो','आज का एक रुपया ऐड कर दो','आज ₹10 खर्च ऐड करो','ಇಂದು ₹10 ಆಡ್ ಮಾಡಿ','आज का ₹1 ऐड।']){
   const action=parser.plan(text,'ADMIN');
   assert.ok(action?.kind==='payment'&&parser.directEntry(action,text),text);
 }
 assert.equal(parser.cleanChatText('हिंदी में जवाब दें। आज का ₹1 ऐड'),'आज का ₹1 ऐड');
 const fallback='I can answer questions about your spending, income, budgets, and savings.';
 assert.match(parser.localizedAnswer(fallback,'hi-IN'),/खर्च/);
 assert.match(parser.localizedAnswer(fallback,'kn-IN'),/ಖರ್ಚು/);
});
