import {test} from 'node:test';
import assert from 'node:assert/strict';
import {language,plan,sensitive} from './assistantPlan';
import {MENU_ITEMS} from './menuItems';

test('voice assistant recognizes daily and ordinary payments across languages',()=>{
 for(const [text,amount,book,expense] of [
  ['Hi AI can we add 10 rupees my expense today with cash category is medical',10,'regular',true],
  ['add Achilles 2000 rupees',2000,'regular',true],
  ['आज दस रुपये दवा का खर्च जोड़ो',10,'regular',true],
  ['ಇಂದು ಹತ್ತು ರೂಪಾಯಿ ಔಷಧ ಖರ್ಚು ಸೇರಿಸಿ',10,'regular',true],
  ['add 10K daily income',10000,'daily',false],
  ['add daily expense 20,000',20000,'daily',true],
  ['दैनिक आय में २ हजार रुपये जोड़ो',2000,'daily',false],
  ['ದೈನಂದಿನ ಖರ್ಚು ೨೦೦ ಸೇರಿಸಿ',200,'daily',true],
 ] as const){
  const p=plan(text,'ADMIN');
  assert.ok(p?.kind==='payment');
  assert.equal(p.amount,amount);assert.equal(p.book,book);assert.equal(p.expense,expense);
  if(amount===10)assert.equal(p.category,'Medicine');
 }
 assert.equal(language('आज'),'hi-IN');assert.equal(language('ಖರ್ಚು'),'kn-IN');
});
test('personal transfers identify a friend, direction and amount',()=>{
 for(const text of ['personal transactions create friend Anand I give 10K','I gave Anand 10k','In personal transactions create one more guy, like Anand. I am giving 10K','I gave 10000 to Anand']){
  const p=plan(text,'ADMIN');
  assert.ok(p?.kind==='payment');assert.equal(p.name,'Anand');assert.equal(p.book,'personal');assert.equal(p.amount,10000);assert.ok(p.expense);
 }
 assert.equal(plan('I gave him 2K','ADMIN')?.kind,'ask');
 assert.equal(plan('create friend Anand','ADMIN')?.kind,'friend');
 assert.equal(plan('आनंद को 2000 रुपये दिए','ADMIN')?.kind,'payment');
 assert.equal(plan('ಆನಂದನಿಗೆ 2000 ಕೊಟ್ಟೆ','ADMIN')?.kind,'payment');
});
test('navigation honors access checks and supports menu labels',()=>{
 for(const item of MENU_ITEMS)assert.deepEqual(plan('open '+item.label,'SUPER_ADMIN'),{kind:'open',route:item.href});
 for(const role of ['ADMIN','STAFF','GENERAL_USER',undefined] as const)assert.equal(plan('open all users',role)?.kind,'ask');
 assert.deepEqual(plan('display Khata for Anand','ADMIN'),{kind:'open',route:'/khata',party:'Anand'});
 assert.deepEqual(plan('सेटिंग खोलो','ADMIN'),{kind:'open',route:'/settings'});
 assert.deepEqual(plan('ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ತೆರೆಯಿರಿ','ADMIN'),{kind:'open',route:'/dashboard'});
 assert.equal(plan('allow all notifications','ADMIN')?.kind,'notifications');
});
test('account commands, privacy and ambiguity',()=>{
 assert.deepEqual(plan('change my name from A to Example Name','ADMIN'),{kind:'rename',name:'Example Name'});
 assert.equal(plan('create user Example Name example@example.invalid 0000000000','ADMIN')?.kind,'user');
 assert.equal(plan('create user Example Name example@example.invalid 0000000000','STAFF')?.kind,'ask');
 assert.ok(sensitive('password'));assert.ok(sensitive('example@example.invalid'));
 for(const text of ['add expense 0','add expense -2','add 20 and 30','add 1.234','add expense tomorrow 40','create user with password','add expense 2 crore'])assert.equal(plan(text,'ADMIN')?.kind,'ask');
 assert.deepEqual(plan('change theme to royal purple','ADMIN'),{kind:'theme',id:'royal-purple'});
 assert.deepEqual(plan('how much daily income this month','ADMIN'),{kind:'balance',period:'month',side:'income'});
 assert.equal(plan('How can I save money?','ADMIN'),undefined);
});

