import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cashAfterLoans,label,query,validAmount,type Summary} from './personal';
import {canOpenRoute,visibleMenuItems} from './menuItems';
import {routeFor} from './noticeModel';

test('personal money affects cash once and keeps the backend totals unchanged',()=>{
 const summary:Summary=Object.freeze({totalMoneyGiven:17000,totalMoneyReceived:3000,outstandingBalance:14000,
  totalFriends:2,pendingFriends:2,partiallyPaidFriends:2,overdueFriends:1,settledFriends:0,totalTransactions:5});
 assert.equal(cashAfterLoans(25000.05,summary),11000.05);
 assert.equal(cashAfterLoans(0,summary),-14000);
 assert.equal(cashAfterLoans(50,{...summary,outstandingBalance:0.01}),49.99);
 assert.equal(cashAfterLoans(50,{...summary,outstandingBalance:0}),50);
});
test('personal amount entry and encoded filters',()=>{
 for(const v of ['','0','0.00','-1','1e2','3.001','NaN','1.2.3'])assert.equal(validAmount(v),false);
 for(const v of ['1','0.01','10000.50'])assert.equal(validAmount(v),true);
 assert.equal(query({q:'A & B',method:'UPI',status:'',start:undefined}),'q=A%20%26%20B&method=UPI');
 assert.equal(label('BANK_TRANSFER'),'Bank Transfer');
});
test('personal navigation and notification permissions',()=>{
 for(const role of ['USER','ADMIN','SUPER_ADMIN']){
  assert.deepEqual(visibleMenuItems(role).slice(1,4).map(x=>x.key),['dashboard','personal-transactions','categories']);
 }
 for(const role of ['STAFF','GENERAL_USER'])assert.equal(canOpenRoute(role,'/personal-transactions'),false);
 assert.equal(routeFor({type:'PERSONAL',id:'demo'}),'/personal-transactions');
 assert.equal(routeFor({type:'PERSONAL',id:'demo'},true),'/khata');
});
