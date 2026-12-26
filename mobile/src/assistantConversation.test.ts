import {test} from 'node:test';
import assert from 'node:assert/strict';
import {interpret,type Conversation} from './assistantConversation';
import {plan,directEntry,language} from './assistantPlan';

test('conversation asks for just the missing information across languages',()=>{
 const first=interpret('Add 500 rupees.','en-IN','ADMIN',{});
 assert.equal(first.draft?.step,'flow');
 const second=interpret('खर्च','hi-IN','ADMIN',{draft:first.draft});
 assert.equal(second.draft?.step,'category');
 const last=interpret('ಮೆಡಿಕಲ್','kn-IN','ADMIN',{draft:second.draft});
 assert.ok(last.action?.kind==='payment');
 assert.equal(last.action.amount,500);assert.equal(last.action.category,'Medicine');
 assert.ok(last.confirmedFields);
 const missing=interpret('Bought tablets','en-IN','ADMIN',{});
 assert.equal(missing.draft?.step,'amount');
 const amount=interpret('₹300','hi-IN','ADMIN',{draft:missing.draft});
 assert.ok(amount.action?.kind==='payment');assert.equal(amount.action.amount,300);assert.equal(amount.action.category,'Medicine');
});
test('tea and informal spending expressions in three languages',()=>{
 for(const [message,category] of [
  ['I spent 50 rupees on tea.','Tea & coffee'],
  ['आज मैंने चाय पर 50 रुपये खर्च किए।','Tea & coffee'],
  ['ಇವತ್ತು ಚಹಾಕ್ಕೆ 50 ರೂಪಾಯಿ ಖರ್ಚು ಮಾಡಿದೆ.','Tea & coffee'],
  ['Hey, I spent 100 rupees on food today.','Food'],
  ['I bought groceries for ₹500.','Groceries'],
  ['Add 500 for groceries.','Groceries'],
  ['Grocery ka 500 add karo.','Groceries'],
  ['ಇವತ್ತು ದಿನಸಿ ಸಾಮಾನಿಗೆ 500 ರೂಪಾಯಿ ಕೊಟ್ಟೆ.','Groceries'],
  ['Yesterday I purchased vegetables for 500.','Groceries'],
  ['I paid 250 for tablets','Medicine'],['Filled petrol 500','Fuel'],['Had breakfast 50','Food'],
  ['Paid room rent 2000','Rent'],['Recharged my mobile 500','Mobile recharge'],['Received my salary 500','Salary']
 ]){
   const p=interpret(message,language(message),'ADMIN',{}).action;
   assert.ok(p?.kind==='payment',message);assert.equal(p.book,'regular',message);
   assert.equal(p.category,category,message);
   if(category==='Tea & coffee')assert.ok(directEntry(p,message),message);
 }
});
test('questions cannot trigger a write and corrections reference a specific saved row',()=>{
 for(const question of ['How can I add ₹500 for medical?', 'How do I delete my last transaction?', 'खर्च कैसे जोड़ें?']){
  const result=interpret(question,language(question),'ADMIN',{});assert.equal(result.action,undefined);assert.ok(result.question);
 }
 const previous=plan('add 500 for medical','ADMIN');
 assert.ok(previous?.kind==='payment');
 const context:Conversation={previous,id:17};
 for(const request of ['Sorry, make it ₹300.','Change the amount to ₹200.','Actually, I paid through UPI.',
 'Change the category to Food.','Change the date to yesterday.','Undo my last transaction.']){
    const p=interpret(request,'en-IN','ADMIN',context).action;
    assert.ok(p?.kind==='change',request);assert.equal(p.id,17);
 }
 const corrected=interpret('Make it 300','en-IN','ADMIN',{pending:previous}).action;
 assert.ok(corrected?.kind==='payment');assert.equal(corrected.amount,300);
 assert.equal(interpret('Undo my last transaction','en-IN','ADMIN',{}).action,undefined);
});


test('budget, goals, comparison and navigation stay in their intended modules',()=>{
 for(const [text,kind] of [['Set my food budget to 5000','budget'],['Am I spending too much?','budget'],
  ['Create a savings goal for Travel of 10K','goal'],['Add 500 to Travel goal','goal'],
  ['Take me to the dashboard','open'],['Go back','open'],['Compare this month’s expenses with last month','report']]){
   assert.equal(interpret(text,'en-IN','ADMIN',{}).action?.kind,kind,text);
 }
});

test('follow-up loan notes and reminders keep the person and never replace another transfer',()=>{
 const context:Conversation={person:'Anand',transfer:{id:'entry',friendId:'friend'}};
 const note=interpret('He will return it next Monday.','en-IN','ADMIN',context).action;
 assert.ok(note?.kind==='transferNote');
 assert.equal(note.id,'entry');assert.equal(note.friendId,'friend');
 const reminder=interpret('Remind me next Monday.','en-IN','ADMIN',context).action;
 assert.ok(reminder?.kind==='note'&&reminder.remind);
 assert.match(reminder.body,/Anand/);
 assert.equal(interpret('He will return it next Monday.','en-IN','ADMIN',{}).action,undefined);
});
