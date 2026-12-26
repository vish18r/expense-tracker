import {test} from 'node:test';
import assert from 'node:assert/strict';
import {plan,directEntry} from './assistantPlan';
import {dates,decision,followUp,dueTime} from './assistantTools';
import {dayStartMs} from './collectionStats';

test('all three cash medical examples target the regular expense ledger',()=>{
 for(const raw of ["Add 10 rupees to today's medical expenses. I paid in cash.",
   'आज मेडिकल का 10 रुपये खर्च जोड़ दो, कैश में दिया।',
   'ಇವತ್ತು ಮೆಡಿಕಲ್ ಖರ್ಚು 10 ರೂಪಾಯಿ ಸೇರಿಸು, ಕ್ಯಾಶ್ ಕೊಟ್ಟಿದ್ದೇನೆ.']){
  const p=plan(raw,'ADMIN');assert.ok(p?.kind==='payment',raw);
  assert.equal(p.book,'regular');assert.equal(p.payment,'Cash');assert.equal(p.amount,10);
  assert.equal(p.category,'Medicine');assert.ok(p.expense);assert.ok(directEntry(p,raw),raw);
 }
});
test('amounts, detected categories and last day',()=>{
 for(const [value,expected] of [['Ten rupees',10],['2K',2000],['Two thousand',2000],['2 hazaar',2000],['2 ಸಾವಿರ',2000],
  ['1 lakh',100000],['Half lakh',50000],['1.5 lakh',150000],['Five hundred',500]] as const){
  const p=plan('add expense '+value,'ADMIN');assert.ok(p?.kind==='payment',value);assert.equal(p.amount,expected);
 }
 for(const [text,category] of [['Bought medicine for ₹200','Medicine'],['Paid ₹500 for petrol','Fuel'],['Had lunch for ₹150','Food'],
  ['Paid electricity bill ₹1,200','Electricity'],['Received salary ₹30,000','Salary'],['Purchased groceries for ₹800','Groceries'],
  ['aaj 100 medical kharcha add karo','Medicine'],['ivattu medical kharchu 100 add maadi','Medicine']]){
  const p=plan(text,'USER');assert.ok(p?.kind==='payment',text);assert.equal(p.category,category);assert.equal(p.expense,category!=='Salary');
 }
 assert.equal(plan('add expense food and petrol 100','USER')?.kind,'ask');
 assert.equal(plan('add expense yesterday 40','USER')?.kind,'payment');
});
test('personal plan, followups and repayments',()=>{
 const full='Create Anand in Personal Transactions, add ₹10,000 that I gave him today, add a note that he will return it next month, and open his transaction details.';
 const p=plan(full,'ADMIN');
 assert.ok(p?.kind==='payment');assert.equal(p.name,'Anand');assert.ok(p.details);assert.equal(p.note,'he will return it next month');
 let due=0;
 for(const command of ['I gave him ₹10,000','Add another ₹2,000','Anand returned ₹3,000']){
  const a=plan(followUp(command,'Anand'),'ADMIN');
  assert.ok(a?.kind==='payment',command);assert.equal(a.name,'Anand');due+=a.expense?a.amount:-a.amount;
 }
 assert.equal(due,9000);
 assert.equal(plan(followUp('How much is pending?','Anand'),'ADMIN')?.kind,'person');
 assert.equal(plan('Add Anand to Personal Transactions','ADMIN')?.kind,'friend');
 assert.equal(plan('I gave Anand another 2K','ADMIN')?.kind,'payment');
});
test('routing for accounts, reminders, reports, notes, and Khata',()=>{
 for(const [text,kind] of [['Ramesh paid ₹2,000 today','baki'],['Show all pending payments','baki'],['Apply Midnight Blue','theme'],
  ['Make a note that I need to pay Anand tomorrow','note'],['Remind me to collect ₹5,000 from Ramesh on Monday','note'],
  ['Show my notes','notes'],['Show my highest expense category','report'],['What is my total expense this month?','report'],
  ['Show today’s expenses','report'],['Delete last expense','change'],['Change last expense to 25','change'],
  ['Disable expense reminders','disableReminder'],['Show Anand’s transactions','person'],['Find user Anand','member'],
  ['Create a staff account for Anand','ask'],['Add ₹5,000 outstanding amount for Ramesh','ask']]){
   assert.equal(plan(text,'ADMIN')?.kind,kind,text);
 }
 assert.deepEqual(dates('2026-01-01','lastMonth'),['2025-12-01','2025-12-31']);
 assert.deepEqual(dates('2026-01-01','lastWeek'),['2025-12-22','2025-12-28']);
 assert.equal(dueTime('2026-01-01','on monday'),dayStartMs('2026-01-05')+9*3600000);
 assert.equal(decision(69,false),'clarify');assert.equal(decision(70,false),'confirm');
 assert.equal(decision(90,false),'execute');assert.equal(decision(100,true),'confirm');
 assert.equal(decision(80,false,{execute:80,confirm:60}),'execute');
});

